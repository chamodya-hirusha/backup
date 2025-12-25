import { API_CONFIG } from '../../constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiResponse } from './types';

// Token storage key
const TOKEN_KEY = 'TOKEN';

export class BaseApiService {
  protected baseURL: string;

  constructor() {
    this.baseURL = API_CONFIG.BASE_URL;
    console.log('[BaseApiService] Base URL:', this.baseURL);
  }

  // Get stored auth token
  protected async getToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  // Store auth token
  protected async setToken(token: string): Promise<void> {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } catch {}
  }

  // Remove auth token
  async removeToken(): Promise<void> {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  // Generic API request
  protected async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      API_CONFIG.TIMEOUT
    );

    try {
      const token = await this.getToken();

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      };

      const url = `${this.baseURL}${endpoint}`;
      console.log('[API]', options.method || 'GET', url, token ? '(with token)' : '(no token)');

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      const text = await response.text();
      let data: any = text;

      if (response.headers.get('content-type')?.includes('application/json')) {
        try {
          data = text ? JSON.parse(text) : {};
        } catch (parseError) {
          console.error('[API] Failed to parse JSON response:', parseError);
          console.error('[API] Response text:', text.substring(0, 500));
          return {
            success: false,
            error: 'Invalid JSON response from server',
            data: null,
          };
        }
      }

      // Log response details for debugging
      if (__DEV__) {
        console.log('[API] Response status:', response.status, response.statusText);
        console.log('[API] Response headers:', Object.fromEntries(response.headers.entries()));
        console.log('[API] Response data structure:', {
          hasData: !!data.data,
          hasContent: !!(data.data?.content),
          isArray: Array.isArray(data.data),
          dataKeys: data.data ? Object.keys(data.data) : [],
          fullData: JSON.stringify(data).substring(0, 500),
        });
      }

      // Check for API Gateway response format: { code: "00", content: {...}, message: "..." }
      // Code "00" means success, other codes mean error
      const apiCode = data?.code;
      const isSuccessByCode = apiCode === '00' || apiCode === 'SUCCESS';
      const isErrorByCode = apiCode && apiCode !== '00' && apiCode !== 'SUCCESS';
      
      // Response is successful if: HTTP 200-299 AND (no code OR code is "00")
      const isSuccess = response.ok && (!apiCode || isSuccessByCode);
      
      if (!isSuccess) {
        const errorMessage = data.message || data.error || response.statusText || `HTTP ${response.status}`;
        
        // Don't log validation errors as errors - they're expected business logic responses
        // Also treat 500 errors with verification messages as validation errors (unverified accounts)
        const errorMsgLower = errorMessage.toLowerCase();
        const isUnverifiedAccountError = 
          response.status === 500 && (
            errorMsgLower.includes('not verified') ||
            errorMsgLower.includes('verify your account') ||
            errorMsgLower.includes('unverified')
          );
        
        const isValidationError = 
          [400, 409, 422].includes(response.status) || 
          ['10', '06'].includes(apiCode) ||
          isErrorByCode ||
          isUnverifiedAccountError;
        
        if (isValidationError) {
          // Validation errors: Log as info in dev mode only
          if (__DEV__) {
            console.log('[API] Validation error response:', {
              status: response.status,
              code: apiCode,
              message: errorMessage,
              url: url,
              method: options.method || 'GET',
            });
          }
        } else {
          // System errors: Log as error
          // Ignore 401 error with code "02" (Invalid credentials)
          const shouldIgnore = response.status === 401 && apiCode === '02';
          
          if (!shouldIgnore) {
            if (__DEV__) {
              console.error('[API] Request failed:', {
                status: response.status,
                statusText: response.statusText,
                error: errorMessage,
                data: data,
                url: url,
                method: options.method || 'GET',
              });
            }
          } else if (__DEV__) {
            // Log as info instead of error for ignored cases
            console.log('[API] Ignored 401 error with code "02":', {
              status: response.status,
              code: apiCode,
              message: errorMessage,
            });
          }
        }
        
        return {
          success: false,
          error: errorMessage,
          message: data.message,
          data: {
            ...data,
            _status: response.status, // Include status in data for debugging
          },
        } as any;
      }

      // If the backend includes a token in the response body,
      // capture and persist it so subsequent requests use it
      const tokenFromResponse =
        data?.data?.content?.token ??
        data?.data?.token ??
        data?.content?.token ??
        data?.token;

      if (typeof tokenFromResponse === 'string' && tokenFromResponse.length > 0) {
        await this.setToken(tokenFromResponse);
      }

      // Extract data with better handling of nested structures
      let extractedData: any;
      if (data && typeof data === 'object') {
        // Check for different response structures:
        // 1. { data: {...} } - standard ResponseDTO
        // 2. { content: {...} } - alternative ResponseDTO format
        // 3. { code: "...", content: {...}, message: "..." } - API Gateway format
        if ('data' in data && data.data !== null && data.data !== undefined) {
          extractedData = data.data;
        } else if ('content' in data && data.content !== null && data.content !== undefined) {
          // Handle API Gateway format: { code, content, message }
          extractedData = data.content;
        } else {
          // Use data directly if no nested structure
          extractedData = data;
        }
      } else {
        extractedData = data;
      }

      if (__DEV__) {
        console.log('[API] Extracted data:', {
          type: typeof extractedData,
          isArray: Array.isArray(extractedData),
          hasContent: !!(extractedData?.content),
          contentIsArray: Array.isArray(extractedData?.content),
          keys: extractedData && typeof extractedData === 'object' ? Object.keys(extractedData) : [],
        });
      }

      return {
        success: true,
        data: extractedData,
        message: (data as any).message,
      };
    } catch (error: any) {
      console.error('[API Error]', {
        message: error?.message,
        name: error?.name,
        stack: error?.stack,
        endpoint: endpoint,
        url: `${this.baseURL}${endpoint}`,
      });

      // Handle AbortError (timeout)
      if (error?.name === 'AbortError') {
        return {
          success: false,
          error: 'Request timeout. Please check your connection and try again.',
        };
      }

      return {
        success: false,
        error: error?.message || 'Network request failed',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Helper: build query string
  protected buildQueryString(params: Record<string, any>): string {
    const query = new URLSearchParams();

    Object.keys(params).forEach(key => {
      const value = params[key];
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, String(value));
      }
    });

    return query.toString() ? `?${query.toString()}` : '';
  }
}

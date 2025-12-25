import { BaseApiService } from './base';
import { ApiResponse, LoginResponseDTO, SignInResponse, SignUpResponse } from './types';

export class AuthApiService extends BaseApiService {
  // ========== AUTH API METHODS (User Service) ==========

  // Login - POST /api/v1/auth/login
  // Request: { email, password }
  // Response: ResponseDTO containing token and user information
  async login(email: string, password: string): Promise<ApiResponse<LoginResponseDTO>> {
    const response = await this.request<LoginResponseDTO>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // Base request method already unwraps ResponseDTO, but token is nested in content
    if (response.success && response.data?.content?.token) {
      await this.setToken(response.data.content.token);
    }

    return response;
  }

  // Register - POST /api/v1/auth/register
  // Request: { name, password, email, phone }
  // Response: ResponseDTO with success/error message
  async register(
    name: string,
    password: string,
    email: string,
    phone: string
  ): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, password, email, phone }),
    });
  }

  // Verify Account - POST /api/v1/auth/verify-account
  // Request: { email, otp }
  // Response: ResponseDTO with verification status and token
  // Response format: { code: "00", content: { token, role }, message: "..." }
  async verifyAccount(email: string, otp: string): Promise<ApiResponse<any>> {
    const response = await this.request<any>('/v1/auth/verify-account', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });

    if (__DEV__) {
      console.log('[AuthAPI] verifyAccount response:', {
        success: response.success,
        hasData: !!response.data,
        dataType: typeof response.data,
        dataKeys: response.data && typeof response.data === 'object' ? Object.keys(response.data) : [],
        hasToken: !!(response.data?.token),
        hasContentToken: !!(response.data?.content?.token),
      });
    }

    // Extract and save token if present in response
    // Response structure after extraction: { token, role } or { content: { token, role } }
    if (response.success && response.data) {
      const token = 
        response.data?.token ||           // Direct token field
        response.data?.content?.token ||  // Nested in content
        (typeof response.data === 'object' && 'token' in response.data ? response.data.token : null);
      
      if (token && typeof token === 'string') {
        await this.setToken(token);
        
        if (__DEV__) {
          console.log('[AuthAPI] Token saved from verify-account response');
        }
      } else if (__DEV__) {
        console.warn('[AuthAPI] No token found in verify-account response');
      }
    }

    return response;
  }

  // Resend Verify - POST /api/v1/auth/resend-verify
  // Request: { email }
  // Response: ResponseDTO with success/error message
  async resendVerify(email: string): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/resend-verify', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  // Forgot Password - POST /api/v1/auth/forgot-password
  // Request: { email }
  // Response: ResponseDTO with success/error message
  async forgotPassword(email: string): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  // Reset Password - POST /api/v1/auth/reset-password
  // Request: { email, password, otp }
  // Response: ResponseDTO with success/error message
  async resetPassword(email: string, password: string, otp: string): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, password, otp }),
    });
  }

  // User Login - POST /api/v1/auth/user/login
  // Request: { email, password }
  // Response: ResponseDTO containing token and user information
  async userLogin(email: string, password: string): Promise<ApiResponse<LoginResponseDTO>> {
    const response = await this.request<LoginResponseDTO>('/v1/auth/user/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // Base request method already unwraps ResponseDTO, but token is nested in content
    if (response.success && response.data?.content?.token) {
      await this.setToken(response.data.content.token);
    }

    return response;
  }

  // Vendor Login - POST /api/v1/auth/vendor/login
  // Request: { email, password }
  // Response: ResponseDTO containing token and vendor information
  async vendorLogin(email: string, password: string): Promise<ApiResponse<LoginResponseDTO>> {
    const response = await this.request<LoginResponseDTO>('/v1/auth/vendor/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // Base request method already unwraps ResponseDTO, but token is nested in content
    if (response.success && response.data?.content?.token) {
      await this.setToken(response.data.content.token);
    }

    return response;
  }

  // Vendor Register - POST /api/v1/auth/vendor/register
  // Request: { name, password, email, phone, website }
  // Response: ResponseDTO with success/error message
  async registerVendor(
    name: string,
    password: string,
    email: string,
    phone: string,
    website: string
  ): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/vendor/register', {
      method: 'POST',
      body: JSON.stringify({ name, password, email, phone, website }),
    });
  }

  // Contact - POST /api/v1/auth/contact
  // Request: { name, email, subject, message }
  // Response: ResponseDTO with success/error message
  async sendContactMessage(
    name: string,
    email: string,
    subject: string,
    message: string
  ): Promise<ApiResponse<any>> {
    // Base request method already unwraps ResponseDTO
    return this.request<any>('/v1/auth/contact', {
      method: 'POST',
      body: JSON.stringify({ name, email, subject, message }),
    });
  }

  // Sign Out
  async signOut(): Promise<void> {
    await this.removeToken();
  }

  // Legacy methods for backward compatibility
  async signIn(email: string, password: string): Promise<ApiResponse<SignInResponse>> {
    // Use the login endpoint
    const loginResponse = await this.login(email, password);
    
    if (loginResponse.success && loginResponse.data) {
      // Extract token from nested content structure
      const token = loginResponse.data?.content?.token || loginResponse.data?.token;
      const loginData = loginResponse.data?.content || loginResponse.data;
      
      // Transform LoginResponseDTO to SignInResponse format
      return {
        success: true,
        data: {
          user: {
            id: loginData.userId?.toString() || '',
            name: loginData.username || '',
            email: email,
          },
          token: token || '',
        },
        message: loginResponse.message,
      };
    }

    return {
      success: false,
      error: loginResponse.error || 'Login failed',
      message: loginResponse.message,
    };
  }

  async signUp(
    name: string,
    email: string,
    password: string,
    phone: string
  ): Promise<ApiResponse<SignUpResponse>> {
    // Use the register endpoint
    const registerResponse = await this.register(name, password, email, phone);
    
    if (registerResponse.success) {
      // After successful registration, login the user
      const loginResponse = await this.login(email, password);
      
      if (loginResponse.success && loginResponse.data) {
        // Extract token from nested content structure
        const token = loginResponse.data?.content?.token || loginResponse.data?.token;
        const loginData = loginResponse.data?.content || loginResponse.data;
        
        return {
          success: true,
          data: {
            user: {
              id: loginData.userId?.toString() || '',
              name: name,
              email: email,
              phone: phone,
            },
            token: token || '',
          },
          message: registerResponse.message,
        };
      }
    }

    return {
      success: false,
      error: registerResponse.error || 'Registration failed',
      message: registerResponse.message,
    };
  }
}


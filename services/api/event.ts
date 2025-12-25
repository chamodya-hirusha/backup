import { BaseApiService } from './base';
import { ApiResponse, Event, EventCreateRequest, EventSearchParams, EventQueryParams, PaginatedResponse } from './types';
import { API_CONFIG } from '../../constants';

export class EventApiService extends BaseApiService {
  // ========== EVENT API METHODS (Event Service) ==========

 

  // Get Event by ID - GET /api/v1/event/{id}
  // Description: Get event details by ID
  // Response: ResponseDTO containing Event
  async getEventById(id: string | number): Promise<ApiResponse<Event>> {
    return this.request<Event>(`/v1/event/${id}`, {
      method: 'GET',
    });
  }

  // Get All Events - GET /api/v1/event
  // Description: Get all events with pagination
  // Query params: page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async getAllEvents(params?: EventQueryParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Event>>(`/v1/event${queryString}`, {
      method: 'GET',
    });
  }

  // Get Scheduled Events - GET /api/v1/event/scheduled
  // Description: Get all scheduled (published) events
  // Query params: page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async getScheduledEvents(params?: EventQueryParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Event>>(`/v1/event/scheduled${queryString}`, {
      method: 'GET',
    });
  }

  // Search Events - GET /api/v1/event/search
  // Description: Search events with basic filters
  // Query params: text, category, location, start, end, page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async searchEvents(params?: EventSearchParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Event>>(`/v1/event/search${queryString}`, {
      method: 'GET',
    });
  }

  // Advanced Search Events - GET /api/v1/event/advanced-search
  // Description: Advanced search with multiple filters
  // Query params: text, category, location, start, end, page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async advancedSearchEvents(params?: EventSearchParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Event>>(`/v1/event/advanced-search${queryString}`, {
      method: 'GET',
    });
  }

  // Update Event - PUT /api/v1/event/{id}
  // Description: Update event details
  // Authentication: Required (VENDOR or ADMIN role)
  // Request: EventCreateRequest
  // Response: ResponseDTO containing Event
  async updateEvent(id: string | number, eventData: EventCreateRequest): Promise<ApiResponse<Event>> {
    return this.request<Event>(`/v1/event/${id}`, {
      method: 'PUT',
      body: JSON.stringify(eventData),
    });
  }

  // Publish Event - POST /api/v1/event/{id}/publish
  // Description: Publish an event (change status to SCHEDULED)
  // Authentication: Required (VENDOR or ADMIN role)
  // Response: ResponseDTO with success/error message
  async publishEvent(id: string | number): Promise<ApiResponse<any>> {
    return this.request<any>(`/v1/event/${id}/publish`, {
      method: 'POST',
    });
  }

  // Cancel Event - POST /api/v1/event/{id}/cancel
  // Description: Cancel an event
  // Authentication: Required (VENDOR or ADMIN role)
  // Request: { reason: string }
  // Response: ResponseDTO with success/error message
  async cancelEvent(id: string | number, reason?: string): Promise<ApiResponse<any>> {
    return this.request<any>(`/v1/event/${id}/cancel`, {
      method: 'POST',
      body: reason ? JSON.stringify({ reason }) : undefined,
    });
  }

  // Event Health Check - GET /api/v1/event/health
  // Description: Health check for Event Service
  // Response: text/plain "Event Service is running!"
  async eventHealthCheck(): Promise<ApiResponse<string>> {
    try {
      const token = await this.getToken();
      
      const headers: HeadersInit = {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      };

      const response = await fetch(`${this.baseURL}/v1/event/health`, {
        method: 'GET',
        headers,
      });

      const text = await response.text();

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP error! status: ${response.status}`,
        };
      }

      return {
        success: true,
        data: text,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Network error. Please check your connection.',
      };
    }
  }

  // ========== PUBLIC EVENT API METHODS (No Authentication Required) ==========

  // Helper method for public requests (no authentication token)
  protected async publicRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      API_CONFIG.TIMEOUT
    );

    try {
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...options.headers,
      };

      const url = `${this.baseURL}${endpoint}`;
      if (__DEV__) {
        console.log('[API] Public Request:', options.method || 'GET', url, '(no token)');
      }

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
          return {
            success: false,
            error: 'Invalid JSON response from server',
            data: null,
          };
        }
      }

      if (!response.ok) {
        const errorMessage = data.message || data.error || response.statusText || `HTTP ${response.status}`;
        return {
          success: false,
          error: errorMessage,
          message: data.message,
        };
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

      return {
        success: true,
        data: extractedData,
        message: (data as any).message,
      };
    } catch (error: any) {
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

  // Get Public Event by ID or Slug - GET /api/v1/public/event
  // Description: Get event by ID or slug (query parameter)
  // Authentication: Not required
  // Query params: id (Long) or slug (String)
  // Response: ResponseDTO containing Event
  async getPublicEvent(id?: string | number, slug?: string): Promise<ApiResponse<Event>> {
    const params: Record<string, any> = {};
    if (id) {
      params.id = id;
    } else if (slug) {
      params.slug = slug;
    }
    const queryString = this.buildQueryString(params);
    return this.publicRequest<Event>(`/v1/public/event${queryString}`, {
      method: 'GET',
    });
  }

  // Get All Public Events - GET /api/v1/public/event/get-all
  // Description: Get all events with pagination (no authentication required)
  // Query params: category (optional), page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async getAllPublicEvents(params?: EventQueryParams & { category?: string }): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.publicRequest<PaginatedResponse<Event>>(`/v1/public/event/get-all${queryString}`, {
      method: 'GET',
    });
  }

  // Get Scheduled Public Events - GET /api/v1/public/event/scheduled
  // Description: Get all scheduled (published) events (no authentication required)
  // Query params: page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async getScheduledPublicEvents(params?: EventQueryParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.publicRequest<PaginatedResponse<Event>>(`/v1/public/event/scheduled${queryString}`, {
      method: 'GET',
    });
  }

  // Search Public Events - GET /api/v1/public/event/search
  // Description: Search events with basic filters (no authentication required)
  // Query params: text, category, location, page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async searchPublicEvents(params?: EventSearchParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.publicRequest<PaginatedResponse<Event>>(`/v1/public/event/search${queryString}`, {
      method: 'GET',
    });
  }

  // Advanced Search Public Events - GET /api/v1/public/event/advanced-search
  // Description: Advanced search with multiple filters (no authentication required)
  // Query params: text, category, location, start, end, page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Event>
  async advancedSearchPublicEvents(params?: EventSearchParams): Promise<ApiResponse<PaginatedResponse<Event>>> {
    const queryString = this.buildQueryString(params || {});
    return this.publicRequest<PaginatedResponse<Event>>(`/v1/public/event/advanced-search${queryString}`, {
      method: 'GET',
    });
  }

  // Public Event Health Check - GET /api/v1/public/event/health
  // Description: Health check for Event Service (no authentication required)
  // Response: text/plain "Event Service is running!"
  async publicEventHealthCheck(): Promise<ApiResponse<string>> {
    try {
      const response = await fetch(`${this.baseURL}/v1/public/event/health`, {
        method: 'GET',
      });

      const text = await response.text();

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP error! status: ${response.status}`,
        };
      }

      return {
        success: true,
        data: text,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Network error. Please check your connection.',
      };
    }
  }
}


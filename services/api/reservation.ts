import { BaseApiService } from './base';
import { ApiResponse, Reservation, ReservationRequestDTO, ReservationStatus, ReservationStatusParams, PaginatedResponse } from './types';

export class ReservationApiService extends BaseApiService {
  // ========== RESERVATION API METHODS (Reservation Service) ==========

  // Create Reservation - POST /api/v1/reservation
  // Description: Create a new reservation for an event
  // Authentication: Required (USER role)
  // Request: ReservationRequestDTO { eventId, ticketType, ticketCount }
  // Note: ticketPrice is NOT required - backend calculates it from event
  // Response: ResponseDTO containing Reservation
  async createReservation(
    eventId: number,
    ticketType: string,
    ticketCount: number,
    ticketPrice: number, // Kept for backward compatibility but not sent to API
    userId: string | number,
    userRole: string
  ): Promise<ApiResponse<Reservation>> {
    // API only accepts eventId, ticketType, and ticketCount
    // Backend calculates price from event data
    const requestBody = {
      eventId,
      ticketType,
      ticketCount,
    };

    if (__DEV__) {
    }

    return this.request<Reservation>('/v1/reservation', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }

  // Get Reservation by ID - GET /api/v1/reservation/{id}
  // Description: Get reservation details by ID
  // Authentication: Required (USER or ADMIN role)
  // Response: ResponseDTO containing Reservation
  async getReservationById(reservationId: number): Promise<ApiResponse<Reservation>> {
    return this.request<Reservation>(`/v1/reservation/${reservationId}`, {
      method: 'GET',
    });
  }

  // Get User Reservations - GET /api/v1/reservation/user-reservations
  // Description: Get all reservations for the authenticated user
  // Authentication: Required (USER role)
  // Query params: page, size, sortBy, direction
  // Response: ResponseDTO containing PaginatedResponse<Reservation>
  async getUserReservations(params?: ReservationStatusParams & { sortBy?: string; direction?: 'ASC' | 'DESC' }): Promise<ApiResponse<PaginatedResponse<Reservation>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Reservation>>(`/v1/reservation/user-reservations${queryString}`, {
      method: 'GET',
    });
  }

  // Get Reservations by Status - GET /api/v1/reservation/status/{status}
  // Description: Get reservations filtered by status
  // Authentication: Required (USER or ADMIN role)
  // Query params: page, size, sort
  // Response: ResponseDTO containing PaginatedResponse<Reservation>
  async getReservationsByStatus(status: ReservationStatus, params?: ReservationStatusParams): Promise<ApiResponse<PaginatedResponse<Reservation>>> {
    const queryString = this.buildQueryString(params || {});
    return this.request<PaginatedResponse<Reservation>>(`/v1/reservation/status/${status}${queryString}`, {
      method: 'GET',
    });
  }

  // Cancel Reservation - POST /api/v1/reservation/cancel
  // Description: Cancel a reservation
  // Authentication: Required (USER or ADMIN role)
  // Request: ReservationRequestDTO { eventId, ticketType, ticketCount }
  // Note: ticketPrice is NOT required - backend calculates it from event
  // Response: ResponseDTO with success/error message
  async cancelReservation(
    eventId: number,
    ticketType: string,
    ticketCount: number,
    ticketPrice: number, // Kept for backward compatibility but not sent to API
    userId: string | number,
    userRole: string
  ): Promise<ApiResponse<any>> {
    // API only accepts eventId, ticketType, and ticketCount
    const requestBody = {
      eventId,
      ticketType,
      ticketCount,
    };

    if (__DEV__) {
    }

    return this.request<any>('/v1/reservation/cancel', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }

  // Reservation Health Check - GET /api/v1/reservation/health
  // Description: Health check for Reservation Service
  // Response: text/plain "Reservation Service is running!"
  async reservationHealthCheck(): Promise<ApiResponse<string>> {
    try {
      const token = await this.getToken();
      
      const headers: HeadersInit = {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      };

      const response = await fetch(`${this.baseURL}/v1/reservation/health`, {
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
}


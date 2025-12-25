import { BaseApiService } from './base';
import { ApiResponse, StripePaymentRequest, StripePaymentResponse, StripeRefundRequest } from './types';

export class PaymentApiService extends BaseApiService {
  // ========== PAYMENT API METHODS (Payment Service) ==========
  // Create Stripe Payment - POST /api/v1/payment/stripe/create
  // Description: Create a Stripe payment for a reservation
  // Authentication: Required (USER role)
  // Request: StripePaymentRequest { reservationId, amount, currency }
  // Response: ResponseDTO containing StripePaymentResponse
  async createStripePayment(
    reservationId: number,
    amount: number,
    currency: string = 'USD',
    userId: string | number
  ): Promise<ApiResponse<StripePaymentResponse>> {
    const requestBody: StripePaymentRequest = {
      reservationId,
      amount,
      currency,
    };

    return this.request<StripePaymentResponse>('/v1/payment/stripe/create', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }

  // Refund Stripe Payment - POST /api/v1/payment/stripe/refund
  // Description: Refund a Stripe payment
  // Authentication: Required (USER or ADMIN role)
  // Request: StripeRefundRequest { reservationId, reason }
  // Response: ResponseDTO with success/error message
  async refundStripePayment(reservationId: number, reason: string): Promise<ApiResponse<any>> {
    const requestBody: StripeRefundRequest = {
      reservationId,
      reason,
    };

    return this.request<any>('/v1/payment/stripe/refund', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }

  // Get User Payments - GET /api/v1/payment/stripe/user-payments
  // Description: Get payment history for the current user
  // Authentication: Required (USER role)
  // Response: ResponseDTO containing array of PaymentResponseDTO
  async getUserPayments(): Promise<ApiResponse<any[]>> {
    return this.request<any[]>('/v1/payment/stripe/user-payments', {
      method: 'GET',
    });
  }

  // Verify Payment - POST /api/v1/payment/stripe/verify-payment
  // Description: Verify payment and update status to SUCCESS
  // Authentication: Required (USER role)
  // Request: { intentId: string }
  // Response: ResponseDTO with payment status
  async verifyPayment(intentId: string): Promise<ApiResponse<any>> {
    const requestBody = {
      intentId,
    };

    return this.request<any>('/v1/payment/stripe/verify-payment', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }
  async paymentHealthCheck(): Promise<ApiResponse<string>> {
    try {
      const token = await this.getToken();
      
      const headers: HeadersInit = {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      };

      const response = await fetch(`${this.baseURL}/v1/payment/health`, {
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


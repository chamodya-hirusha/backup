import React, { useState, useEffect } from 'react';
import {
   View,
   Text,
   StyleSheet,
   TouchableOpacity,
   ScrollView,
   Dimensions,
   Platform,
   ActivityIndicator,
   Alert
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStripe } from '@stripe/stripe-react-native';
import { useTheme } from '../context/ThemeContext';
import { Event } from '../constants';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface TicketType {
   id: string;
   name: string;
   price: number;
   quantity: number;
}

type ConfirmPayRouteProp = RouteProp<{ 
   ConfirmPay: { 
      event: Event;
      tickets?: TicketType[];
      total?: number;
   } 
}, 'ConfirmPay'>;

const { width } = Dimensions.get('window');

const SERVICE_FEE = 10;

const ConfirmPay = () => {
   const navigation = useNavigation();
   const route = useRoute<ConfirmPayRouteProp>();
   const { user } = useAuth();
   const { colors, theme } = useTheme();
   const { initPaymentSheet, presentPaymentSheet } = useStripe();

   const event = route.params?.event;
   const tickets = route.params?.tickets || [];

   const [processing, setProcessing] = useState(false);
   const [paymentSheetReady, setPaymentSheetReady] = useState(false);
   const [paymentData, setPaymentData] = useState<{
      payment: any;
      reservation: any;
      ticketDetails: any;
      total: number;
   } | null>(null);
   const [personalDetails, setPersonalDetails] = useState<{
      name: string;
      email: string;
      phone: string;
   } | null>(null);
   const [loadingDetails, setLoadingDetails] = useState(false);

   // Calculate ticket details from tickets array or fallback to event price
   const getTicketDetails = React.useMemo(() => {
      if (tickets.length > 0) {
         const ticket = tickets[0]; // Only one ticket type allowed

         // Get actual price from event based on ticket type
         let actualPrice = ticket.price;
         if (event) {
            const ticketTypeUpper = ticket.id.toUpperCase();
            if (ticketTypeUpper.includes('VIP')) {
               actualPrice = event.vipTicketPrice || ticket.price;
            } else if (ticketTypeUpper.includes('PREMIUM')) {
               actualPrice = event.premiumTicketPrice || ticket.price;
            } else {
               actualPrice = event.generalTicketPrice || ticket.price;
            }
         }

         const details = {
            type: ticket.name || 'General',
            quantity: ticket.quantity || 1,
            price: actualPrice || 0,
            total: (actualPrice || 0) * (ticket.quantity || 1)
         };

         return details;
      }
      
      // Fallback for old navigation or missing tickets
      const fallbackPrice = event?.generalTicketPrice || (event as any)?.price || 75;
      return {
         type: 'General',
         quantity: 2,
         price: fallbackPrice,
         total: fallbackPrice * 2
      };
   }, [tickets, event]);

   const ticketDetails = getTicketDetails;
   const totalAmount = (ticketDetails.total || 0) + SERVICE_FEE;

   // Load personal details on mount
   useEffect(() => {
      const loadPersonalDetails = async () => {
         if (!user) {
            return;
         }

         setLoadingDetails(true);
         try {
            // Try to get full user details from API
            const userResponse = await apiService.user.getCurrentUser();
            
            if (userResponse.success && userResponse.data) {
               let userData: any = userResponse.data;
               
               // Handle nested response structure
               if (userData && typeof userData === 'object' && 'content' in userData && userData.content) {
                  userData = userData.content;
               }
               if (userData && typeof userData === 'object' && 'data' in userData && userData.data) {
                  userData = userData.data;
               }

               setPersonalDetails({
                  name: userData?.name || user.name || '',
                  email: userData?.email || user.email || '',
                  phone: userData?.phone || user.phone || '',
               });
            } else {
               // Fallback to user from context
               setPersonalDetails({
                  name: user.name || '',
                  email: user.email || '',
                  phone: user.phone || '',
               });
            }
         } catch (error) {
            console.error('[ConfirmPay] Error loading personal details:', error);
            // Fallback to user from context
            setPersonalDetails({
               name: user.name || '',
               email: user.email || '',
               phone: user.phone || '',
            });
         } finally {
            setLoadingDetails(false);
         }
      };

      loadPersonalDetails();
   }, [user]);

   // Validate that we have valid ticket details
   if (!ticketDetails || ticketDetails.price === 0 || ticketDetails.quantity === 0) {
      if (__DEV__) {
         console.warn('[ConfirmPay] Invalid ticket details:', ticketDetails);
      }
   }

   // Map ticket type name to API ticket type
   const mapTicketTypeToAPI = (ticketName: string): string => {
      const upperName = ticketName.toUpperCase();
      if (upperName.includes('VIP')) return 'VIP';
      if (upperName.includes('PREMIUM')) return 'PREMIUM';
      return 'GENERAL';
   };

   const initializePaymentSheet = async (clientSecret: string) => {
      if (!user) {
         Alert.alert('Authentication Required', 'Please sign in to complete payment');
         return false;
      }

      const { error } = await initPaymentSheet({
         paymentIntentClientSecret: clientSecret,
         merchantDisplayName: 'Ticket Booking',
         allowsDelayedPaymentMethods: true,
         // Remove billing address and zip code collection
         // @ts-ignore - billingDetailsCollectionConfiguration types may not be fully defined
         billingDetailsCollectionConfiguration: {
            name: 'never' as any,
            email: 'never' as any,
            phone: 'never' as any,
            address: 'never' as any,
         },
      });

      if (error) {
         console.error('[ConfirmPay] Payment sheet initialization error:', error);
         Alert.alert('Payment Error', error.message || 'Failed to initialize payment. Please try again.');
         return false;
      }

      setPaymentSheetReady(true);
      return true;
   };

   const openPaymentSheet = async () => {
      if (!paymentData) {
         Alert.alert('Error', 'Payment data is missing');
         return;
      }

      setProcessing(true);

      const { error } = await presentPaymentSheet();

      if (error) {
         // Ignore user-initiated cancellations
         if (error.code === 'Canceled') {
            console.log('[ConfirmPay] Payment flow canceled by user');
            setProcessing(false);
            setPaymentSheetReady(false);
            return;
         }
         
         // Handle actual payment errors
         console.error('[ConfirmPay] Payment sheet error:', error);
         let errorMessage = error.message || 'Payment failed. Please try again.';
         
         // Try to cancel reservation if payment fails
         try {
            const ticketType = mapTicketTypeToAPI(paymentData.ticketDetails.type);
            await apiService.reservation.cancelReservation(
               parseInt(event.id),
               ticketType,
               paymentData.ticketDetails.quantity,
               paymentData.ticketDetails.price,
               user?.id || '',
               (user as any)?.role || 'USER'
            );
         } catch (cancelError) {
            console.error('[ConfirmPay] Failed to cancel reservation:', cancelError);
         }

         Alert.alert('Payment Failed', errorMessage);
         setProcessing(false);
         setPaymentSheetReady(false);
         return;
      }

      // Payment succeeded
      console.log('[ConfirmPay] Payment succeeded! Navigating to success screen...');
      
      // Navigate to success screen
      (navigation as any).navigate('PaymentSuccess', {
         event,
         reservation: paymentData.reservation,
         payment: paymentData.payment,
         ticketDetails: paymentData.ticketDetails,
         total: paymentData.total,
      });

      setProcessing(false);
      setPaymentSheetReady(false);
      setPaymentData(null);
   };

   const handlePay = async () => {
      if (!event || !event.id) {
         Alert.alert('Error', 'Event information is missing');
         return;
      }

      if (!user) {
         Alert.alert('Authentication Required', 'Please sign in to complete payment');
         return;
      }

      setProcessing(true);

      try {
         // Validate inputs before making API call
         const eventId = parseInt(event.id);
         if (isNaN(eventId) || eventId <= 0) {
            Alert.alert('Invalid Event', 'Event ID is invalid. Please try again.');
            setProcessing(false);
            return;
         }

         if (ticketDetails.quantity <= 0 || ticketDetails.quantity > 10) {
            Alert.alert('Invalid Quantity', 'Please select between 1 and 10 tickets.');
            setProcessing(false);
            return;
         }

         if (ticketDetails.price <= 0) {
            Alert.alert('Invalid Price', 'Ticket price is invalid. Please try again.');
            setProcessing(false);
            return;
         }

         // Step 1: Create reservation
         const ticketType = mapTicketTypeToAPI(ticketDetails.type);
         const ticketPrice = ticketDetails.price;
         const ticketCount = ticketDetails.quantity;

         const reservationResponse = await apiService.reservation.createReservation(
            eventId,
            ticketType,
            ticketCount,
            ticketPrice,
            user.id,
            (user as any).role || 'USER'
         );

         if (!reservationResponse.success || !reservationResponse.data) {
            let errorMessage = reservationResponse.error || reservationResponse.message || 'Failed to create reservation';
            
            // Check for specific error codes
            const responseData = (reservationResponse as any).data;
            if (responseData?.code) {
               // Handle specific error codes
               if (responseData.code === '05') {
                  errorMessage = 'Server error occurred. Please check your connection and try again.';
               } else if (responseData.code === '01') {
                  errorMessage = 'Invalid request. Please check your ticket selection.';
               }
            }
            
            // Provide user-friendly error messages
            if (errorMessage.toLowerCase().includes('inactive')) {
               errorMessage = 'Your account is inactive. Please contact support.';
            } else if (errorMessage.toLowerCase().includes('not verified') || errorMessage.toLowerCase().includes('verified')) {
               errorMessage = 'Please verify your email before making a reservation.';
            } else if (errorMessage.toLowerCase().includes('in progress') || errorMessage.toLowerCase().includes('over')) {
               errorMessage = 'This event is no longer available for reservations.';
            } else if (errorMessage.toLowerCase().includes('unexpected error')) {
               errorMessage = 'An unexpected error occurred. Please try again later or contact support.';
            }

            Alert.alert('Reservation Failed', errorMessage);
            setProcessing(false);
            return;
         }

         const reservation = reservationResponse.data;

         // Step 2: Process payment
         const paymentAmount = totalAmount; // Total including service fee

         const paymentResponse = await apiService.payment.createStripePayment(
            reservation.id,
            paymentAmount,
            'USD',
            user.id
         );

         if (!paymentResponse.success) {
            let errorMessage = paymentResponse.error || paymentResponse.message || 'Payment failed';
            
            // Try to cancel reservation if payment fails
            try {
               await apiService.reservation.cancelReservation(
                  parseInt(event.id),
                  ticketType,
                  ticketCount,
                  ticketPrice,
                  user.id,
                  (user as any).role || 'USER'
               );
            } catch (cancelError) {
               console.error('[ConfirmPay] Failed to cancel reservation:', cancelError);
            }

            Alert.alert('Payment Failed', errorMessage);
            setProcessing(false);
            return;
         }

         const payment = paymentResponse.data;

         // Step 3: Initialize Payment Sheet with clientSecret
         if (!payment.clientSecret) {
            Alert.alert('Payment Error', 'Payment initialization failed. Please try again.');
            setProcessing(false);
            
            // Try to cancel reservation
            try {
               await apiService.reservation.cancelReservation(
                  parseInt(event.id),
                  ticketType,
                  ticketCount,
                  ticketPrice,
                  user.id,
                  (user as any).role || 'USER'
               );
            } catch (cancelError) {
               console.error('[ConfirmPay] Failed to cancel reservation:', cancelError);
            }
            return;
         }

         // Store payment data for later use
         setPaymentData({
            payment,
            reservation,
            ticketDetails: {
               type: ticketDetails.type,
               quantity: ticketDetails.quantity,
               price: ticketDetails.price,
            },
            total: totalAmount,
         });

         // Initialize Payment Sheet
         const initialized = await initializePaymentSheet(payment.clientSecret);
         
         if (!initialized) {
            setProcessing(false);
            // Try to cancel reservation
            try {
               await apiService.reservation.cancelReservation(
                  parseInt(event.id),
                  ticketType,
                  ticketCount,
                  ticketPrice,
                  user.id,
                  (user as any).role || 'USER'
               );
            } catch (cancelError) {
               console.error('[ConfirmPay] Failed to cancel reservation:', cancelError);
            }
            return;
         }

         setProcessing(false);
         // Payment sheet is ready, user can now click to open it

      } catch (error: any) {
         console.error('[ConfirmPay] Payment error:', {
            message: error.message,
            name: error.name,
            stack: error.stack,
            error: error,
         });
         
         let errorMessage = 'An unexpected error occurred. Please try again.';
         
         if (error.message) {
            if (error.message.includes('Network') || error.message.includes('fetch')) {
               errorMessage = 'Network error. Please check your internet connection and try again.';
            } else if (error.message.includes('timeout')) {
               errorMessage = 'Request timed out. Please try again.';
            } else {
               errorMessage = error.message;
            }
         }
         
         Alert.alert('Error', errorMessage);
      } finally {
         setProcessing(false);
      }
   };

   // Show error if essential data is missing
   if (!event) {
      return (
         <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={styles.header}>
               <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                  <MaterialIcons name="arrow-back-ios" size={24} color={colors.text} />
               </TouchableOpacity>
               <Text style={[styles.headerTitle, { color: colors.text }]}>Confirm & Pay</Text>
               <View style={{ width: 40 }} />
            </View>
            <View style={styles.errorContainer}>
               <Text style={[styles.errorText, { color: colors.text }]}>Event information is missing</Text>
               <TouchableOpacity
                  style={[styles.backButton, { backgroundColor: colors.primary, padding: 12, borderRadius: 8, marginTop: 16 }]}
                  onPress={() => navigation.goBack()}
               >
                  <Text style={{ color: theme === 'dark' ? '#000' : '#fff', fontWeight: '600' }}>Go Back</Text>
               </TouchableOpacity>
            </View>
         </SafeAreaView>
      );
   }

   return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
         {/* Header */}
         <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
               <MaterialIcons name="arrow-back-ios" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Confirm & Pay</Text>
            <View style={{ width: 40 }} />
         </View>

         <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
            {/* Order Summary */}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
               <Text style={[
                  styles.sectionTitle, 
                  { color: colors.primary },
                  theme === 'dark' && { 
                     textShadowColor: colors.primary,
                     textShadowOffset: { width: 0, height: 0 },
                     textShadowRadius: 10
                  }
               ]}>Order Summary</Text>

               <View style={[styles.summaryRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.rowItem}>
                     <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>
                        {event?.name || (event as any)?.title || 'Event'}
                     </Text>
                     <Text style={[styles.itemValue, { color: colors.text }]}>
                        {event?.date ? (() => {
                           try {
                              return new Date(event.date).toLocaleDateString('en-US', {
                                 month: 'short',
                                 day: 'numeric',
                                 year: 'numeric'
                              });
                           } catch {
                              return event.date;
                           }
                        })() : 'TBD'}
                     </Text>
                  </View>
                  <View style={styles.rowItem}>
                     <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>
                        Tickets ({ticketDetails?.quantity || 0} x {ticketDetails?.type || 'General'} @ ${(ticketDetails?.price || 0).toFixed(2)})
                     </Text>
                     <Text style={[styles.itemValue, { color: colors.text }]}>
                        ${(ticketDetails?.total || 0).toFixed(2)}
                     </Text>
                  </View>
                  <View style={styles.rowItem}>
                     <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>Service Fee</Text>
                     <Text style={[styles.itemValue, { color: colors.text }]}>${SERVICE_FEE.toFixed(2)}</Text>
                  </View>
               </View>

               <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>Total</Text>
                  <Text style={[
                     styles.totalValue, 
                     { color: colors.primary },
                     theme === 'dark' && { 
                        textShadowColor: colors.primary,
                        textShadowOffset: { width: 0, height: 0 },
                        textShadowRadius: 10
                     }
                  ]}>
                     ${(totalAmount || 0).toFixed(2)}
                  </Text>
               </View>
            </View>

            {/* Personal Details */}
            {personalDetails && (
               <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 24 }]}>
                  <Text style={[
                     styles.sectionTitle, 
                     { color: colors.primary },
                     theme === 'dark' && { 
                        textShadowColor: colors.primary,
                        textShadowOffset: { width: 0, height: 0 },
                        textShadowRadius: 10
                     }
                  ]}>Personal Details</Text>
                  
                  <View style={[styles.summaryRow, { borderBottomColor: colors.border }]}>
                     <View style={styles.rowItem}>
                        <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>Name</Text>
                        <Text style={[styles.itemValue, { color: colors.text }]}>
                           {personalDetails.name || 'Not provided'}
                        </Text>
                     </View>
                     <View style={styles.rowItem}>
                        <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>Email</Text>
                        <Text style={[styles.itemValue, { color: colors.text }]}>
                           {personalDetails.email || 'Not provided'}
                        </Text>
                     </View>
                     {personalDetails.phone && (
                        <View style={styles.rowItem}>
                           <Text style={[styles.itemLabel, { color: colors.textSecondary }]}>Phone</Text>
                           <Text style={[styles.itemValue, { color: colors.text }]}>
                              {personalDetails.phone}
                           </Text>
                        </View>
                     )}
                  </View>
               </View>
            )}

            {/* Payment Information */}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 24 }]}>
               <Text style={[
                  styles.sectionTitle, 
                  { color: colors.primary },
                  theme === 'dark' && { 
                     textShadowColor: colors.primary,
                     textShadowOffset: { width: 0, height: 0 },
                     textShadowRadius: 10
                  }
               ]}>Payment</Text>
               <Text style={[styles.paymentInfoText, { color: colors.textSecondary }]}>
                  Click "Pay Now" to securely complete your payment using Stripe's secure payment system.
               </Text>
            </View>

         </ScrollView>

         {/* Footer Button */}
         <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
            {!paymentSheetReady ? (
               <TouchableOpacity
                  style={[
                     styles.payButton, 
                     { 
                        backgroundColor: processing ? colors.inputBackground : colors.primary, 
                        shadowColor: colors.primary,
                        opacity: processing ? 0.6 : 1
                     }
                  ]}
                  onPress={handlePay}
                  disabled={processing}
               >
                  {processing ? (
                     <ActivityIndicator size="small" color={theme === 'dark' ? '#000' : '#fff'} />
                  ) : (
                     <>
                        <Text style={[styles.payButtonText, { color: theme === 'dark' ? '#000' : '#fff' }]}>PAY NOW</Text>
                        <Text style={[styles.payButtonAmount, { color: theme === 'dark' ? '#000' : '#fff' }]}>${totalAmount.toFixed(2)}</Text>
                     </>
                  )}
               </TouchableOpacity>
            ) : (
               <TouchableOpacity
                  style={[
                     styles.payButton, 
                     { 
                        backgroundColor: processing ? colors.inputBackground : colors.primary, 
                        shadowColor: colors.primary,
                        opacity: processing ? 0.6 : 1
                     }
                  ]}
                  onPress={openPaymentSheet}
                  disabled={processing}
               >
                  {processing ? (
                     <ActivityIndicator size="small" color={theme === 'dark' ? '#000' : '#fff'} />
                  ) : (
                     <>
                        <MaterialIcons name="lock" size={20} color={theme === 'dark' ? '#000' : '#fff'} />
                        <Text style={[styles.payButtonText, { color: theme === 'dark' ? '#000' : '#fff' }]}>COMPLETE PAYMENT</Text>
                        <Text style={[styles.payButtonAmount, { color: theme === 'dark' ? '#000' : '#fff' }]}>${totalAmount.toFixed(2)}</Text>
                     </>
                  )}
               </TouchableOpacity>
            )}
         </View>
      </SafeAreaView>
   );
};

const styles = StyleSheet.create({
   container: {
      flex: 1,
   },
   header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
   },
   backButton: {
      padding: 8,
   },
   headerTitle: {
      fontSize: 18,
      fontWeight: 'bold',
   },
   scrollView: {
      flex: 1,
      paddingHorizontal: 20,
      paddingTop: 10,
   },
   card: {
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
   },
   sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      marginBottom: 16,
   },
   summaryRow: {
      borderBottomWidth: 1,
      paddingBottom: 16,
      marginBottom: 16,
      gap: 12,
   },
   rowItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
   },
   itemLabel: {
      fontSize: 14,
   },
   itemValue: {
      fontSize: 14,
      fontWeight: '500',
   },
   totalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
   },
   totalLabel: {
      fontSize: 16,
      fontWeight: '600',
   },
   totalValue: {
      fontSize: 24,
      fontWeight: 'bold',
   },
   paymentInfoText: {
      fontSize: 14,
      lineHeight: 20,
      marginTop: 8,
   },
   footer: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      padding: 20,
      paddingBottom: Platform.OS === 'ios' ? 34 : 20,
      borderTopWidth: 1,
   },
   payButton: {
      height: 56,
      borderRadius: 28,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 10,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 10,
      elevation: 5,
   },
   payButtonText: {
      fontSize: 18,
      fontWeight: 'bold',
   },
   payButtonAmount: {
      fontSize: 18,
      fontWeight: 'bold',
   },
   errorContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 40,
   },
   errorText: {
      fontSize: 16,
      textAlign: 'center',
      marginBottom: 16,
   },
});

export default ConfirmPay;
import React, { useState } from 'react';
import {
   View,
   Text,
   StyleSheet,
   TouchableOpacity,
   ScrollView,
   Dimensions,
   ActivityIndicator,
   Alert,
   Platform,
   Share
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { MaterialIcons, Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { Ticket } from '../constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { requestMediaLibraryPermissionWithAlert } from '../utils/permissions';

type TicketDetailRouteProp = RouteProp<{ TicketDetail: { ticket: Ticket } }, 'TicketDetail'>;

const { width } = Dimensions.get('window');

const TicketDetail = () => {
   const navigation = useNavigation();
   const route = useRoute<TicketDetailRouteProp>();
   const { ticket } = route.params;
   const { colors, theme } = useTheme();
   const [qrLoading, setQrLoading] = useState(true);
   const [qrError, setQrError] = useState(false);
   const [downloading, setDownloading] = useState(false);
   const [sharing, setSharing] = useState(false);

   // Generate QR code URL from qrToken
   const getQrCodeUrl = () => {
      if (ticket.qrCode) {
         // URL encode the qrToken to handle special characters
         const encodedToken = encodeURIComponent(ticket.qrCode);
         return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedToken}`;
      }
      // Fallback if no qrToken
      return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${ticket.id}`;
   };

   // Generate HTML template for PDF
   const generateTicketHTML = (qrCodeBase64: string) => {
      const eventTitle = ticket.eventTitle || 'Event Ticket';
      const date = ticket.date || 'TBA';
      const location = ticket.location || 'TBA';
      // Use seat from ticket, or generate a default based on tier if not available
      const seat = ticket.seat || (() => {
         const tier = ticket.tier || 'General';
         const sectionMap: { [key: string]: string } = {
            'VIP': 'BLOCK A',
            'Premium': 'BLOCK B',
            'General': 'BLOCK C'
         };
         const section = sectionMap[tier] || 'BLOCK C';
         const ticketIdNum = parseInt(ticket.id.replace(/\D/g, '')) || 1;
         const rowNum = (ticketIdNum % 20) + 1;
         const seatNum = (ticketIdNum % 50) + 1;
         return `${section} / ROW ${rowNum} / SEAT ${seatNum}`;
      })();
      const ticketId = ticket.id || 'N/A';
      const qrToken = ticket.qrCode || 'N/A';
      const ticketTier = ticket.tier || 'General Entry Pass';
      
      // Calculate generation date in TypeScript (not JavaScript)
      const generatedDate = new Date().toLocaleDateString('en-US', {
         year: 'numeric',
         month: 'long',
         day: 'numeric',
         hour: '2-digit',
         minute: '2-digit'
      });

      return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Event Ticket - Professional Template</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background-color: #f4f4f7;
            color: #2d3436;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            padding: 20px;
        }

        /* Ticket Layout */
        .ticket-wrapper {
            max-width: 850px;
            width: 100%;
            box-shadow: 0 15px 30px rgba(0, 0, 0, 0.1);
        }

        .ticket {
            background: white;
            display: flex;
            border-radius: 16px;
            overflow: hidden;
            position: relative;
            background-image: 
                radial-gradient(circle at 0 50%, transparent 15px, white 15px),
                radial-gradient(circle at 100% 50%, transparent 15px, white 15px);
        }

        /* Main Content Section */
        .ticket-main {
            flex: 3;
            padding: 40px;
            border-right: 2px dashed #dfe6e9;
            position: relative;
        }

        /* Stub / Tear-off Section */
        .ticket-stub {
            flex: 1.2;
            background: #fafafa;
            padding: 40px 30px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
        }

        /* Security Strip */
        .security-strip {
            position: absolute;
            top: 0;
            left: 0;
            width: 8px;
            height: 100%;
            background: linear-gradient(to bottom, #d4af37, #f1c40f, #d4af37);
        }

        /* Typography */
        .event-category {
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 3px;
            color: #d4af37;
            margin-bottom: 8px;
            display: block;
        }

        .event-title {
            font-size: 32px;
            font-weight: 900;
            line-height: 1.1;
            margin-bottom: 25px;
            color: #1a1a1a;
            text-transform: uppercase;
        }

        .info-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 25px;
        }

        .info-item label {
            display: block;
            font-size: 11px;
            text-transform: uppercase;
            color: #636e72;
            font-weight: 700;
            letter-spacing: 1px;
            margin-bottom: 4px;
        }

        .info-item span {
            font-size: 16px;
            font-weight: 600;
            color: #1a1a1a;
        }

        /* QR Styling */
        .qr-container {
            background: white;
            padding: 10px;
            border: 1px solid #dfe6e9;
            border-radius: 12px;
            margin-bottom: 15px;
            box-shadow: 0 4px 10px rgba(0,0,0,0.05);
        }

        .qr-container img {
            width: 140px;
            height: 140px;
            display: block;
        }

        .stub-id {
            font-family: "Courier New", Courier, monospace;
            font-size: 13px;
            font-weight: bold;
            color: #636e72;
        }

        .ticket-id-large {
            margin-top: auto;
            font-family: "Courier New", Courier, monospace;
            font-size: 14px;
            color: #636e72;
            border-top: 1px solid #dfe6e9;
            padding-top: 20px;
        }

        /* Print Media Queries */
        @media print {
            body { 
                background: white !important; 
                padding: 0 !important; 
            }
            .ticket-wrapper { 
                box-shadow: none !important; 
                max-width: 100% !important; 
            }
            .ticket { 
                border: 1px solid #eee !important; 
                background: white !important; 
            }
            .ticket-stub { 
                background: white !important; 
            }
            @page { 
                margin: 1cm; 
            }
        }

        /* Mobile Adjustments */
        @media (max-width: 650px) {
            .ticket { 
                flex-direction: column; 
            }
            .ticket-main { 
                border-right: none; 
                border-bottom: 2px dashed #dfe6e9; 
            }
            .ticket-stub { 
                padding: 30px; 
            }
            .qr-container img { 
                width: 100px; 
                height: 100px; 
            }
        }
    </style>
</head>
<body>

    <div class="ticket-wrapper">
        <div class="ticket">
            <!-- Security Strip -->
            <div class="security-strip"></div>

            <!-- Main Content Area -->
            <div class="ticket-main">
                <span class="event-category">Premium Admittance</span>
                <h1 class="event-title">${eventTitle}</h1>
                
                <div class="info-grid">
                    <div class="info-item">
                        <label>Date & Time</label>
                        <span>${date}</span>
                    </div>
                    <div class="info-item">
                        <label>Venue Location</label>
                        <span>${location}</span>
                    </div>
                    <div class="info-item">
                        <label>Assigned Seat</label>
                        <span>${seat}</span>
                    </div>
                    <div class="info-item">
                        <label>Ticket Type</label>
                        <span>${ticketTier}</span>
                    </div>
                </div>

                <div class="ticket-id-large">
                    IDENTIFIER: <span style="color: #000;">${ticketId}</span>
                </div>
            </div>

            <!-- Verification Stub -->
            <div class="ticket-stub">
                <div class="qr-container">
                    <img src="data:image/png;base64,${qrCodeBase64}" alt="Verification QR">
                </div>
                <div class="info-item" style="margin-bottom: 10px;">
                    <label>Entry Token</label>
                    <span class="stub-id">${qrToken}</span>
                </div>
                <div style="font-size: 10px; color: #aaa; text-transform: uppercase; font-weight: bold;">
                    Scan at Entrance
                </div>
            </div>
        </div>

        <!-- Professional Footer for the Page -->
        <div style="margin-top: 20px; text-align: center; color: #636e72; font-size: 12px;">
            <p>Please present this digital or printed pass upon arrival. Photo ID may be required.</p>
            <p style="margin-top: 5px;">Generated on: ${generatedDate}</p>
        </div>
    </div>

</body>
</html>
      `;
   };

   // Download ticket as PDF
   const handleDownload = async () => {
      if (!ticket.qrCode) {
         Alert.alert('Error', 'QR code is not available for this ticket.');
         return;
      }

      try {
         setDownloading(true);
         const qrCodeUrl = getQrCodeUrl();
         
         // For iOS, we try to get media library permission to save PDFs to Files app
         // For Android, we skip MediaLibrary entirely - no permissions needed for file system
         let hasPermission = false;
         if (Platform.OS === 'ios') {
            hasPermission = await requestMediaLibraryPermissionWithAlert();
            // If permission denied on iOS, PDF will still be saved to app directory
         }

         // Step 1: Download QR code image and convert to base64
         const sanitizedId = ticket.id.replace(/[^a-zA-Z0-9]/g, '_');
         const tempQrFileUri = FileSystem.documentDirectory + `temp_qr_${sanitizedId}.png`;
         
         console.log('[TicketDetail] Downloading QR code from:', qrCodeUrl);
         const qrDownloadResult = await FileSystem.downloadAsync(qrCodeUrl, tempQrFileUri);

         if (qrDownloadResult.status !== 200) {
            throw new Error(`Failed to download QR code. Status: ${qrDownloadResult.status}`);
         }

         // Read QR code image as base64
         const qrBase64 = await FileSystem.readAsStringAsync(tempQrFileUri, {
            encoding: FileSystem.EncodingType.Base64,
         });

         // Step 2: Generate HTML template with ticket details and QR code
         const htmlContent = generateTicketHTML(qrBase64);

         // Step 3: Generate PDF from HTML
         const { uri: pdfUri } = await Print.printToFileAsync({
            html: htmlContent,
            base64: false,
         });

         // Step 4: Create final PDF filename
         const timestamp = new Date().getTime();
         const sanitizedToken = ticket.qrCode.substring(0, 8).replace(/[^a-zA-Z0-9]/g, '_');
         const pdfFileName = `ticket_${sanitizedId}_${sanitizedToken}_${timestamp}.pdf`;
         const finalPdfUri = FileSystem.documentDirectory + pdfFileName;

         // Move PDF to final location
         await FileSystem.moveAsync({
            from: pdfUri,
            to: finalPdfUri,
         });

         // Step 5: Save PDF to Downloads folder
         // On Android: Use Sharing API which allows user to save to Downloads via file picker
         // On iOS: Save to MediaLibrary which appears in Files app Downloads folder
         let savedToDownloads = false;
         
         if (Platform.OS === 'android') {
            // On Android, use Sharing API to let user save to Downloads folder
            // This opens the system share sheet where user can choose "Save to Downloads"
            try {
               const isAvailable = await Sharing.isAvailableAsync();
               if (isAvailable) {
                  // Share the PDF - user can choose to save to Downloads
                  await Sharing.shareAsync(finalPdfUri, {
                     mimeType: 'application/pdf',
                     dialogTitle: 'Save Ticket PDF',
                     UTI: 'com.adobe.pdf',
                  });
                  savedToDownloads = true;
               } else {
                  // If sharing not available, PDF is in document directory
                  // User can access it via file manager
                  savedToDownloads = false;
               }
            } catch (shareError: any) {
               // If sharing fails, PDF is still in document directory
               console.error('[TicketDetail] Could not share PDF:', shareError?.message);
               savedToDownloads = false;
            }
         } else if (Platform.OS === 'ios' && hasPermission) {
            // On iOS, save to MediaLibrary which appears in Files app Downloads
            try {
               const asset = await MediaLibrary.createAssetAsync(finalPdfUri);
               
               // Try to create album for tickets or add to existing
               try {
                  await MediaLibrary.createAlbumAsync('Downloads', asset, false);
               } catch (albumError: any) {
                  // Album might already exist, try to add to existing album
                  const albums = await MediaLibrary.getAlbumsAsync();
                  const existingAlbum = albums.find(album => album.title === 'Downloads');
                  if (existingAlbum) {
                     await MediaLibrary.addAssetsToAlbumAsync([asset], existingAlbum, false);
                  } else {
                     // If Downloads album doesn't exist, create Ticket PDFs album
                     try {
                        await MediaLibrary.createAlbumAsync('Ticket PDFs', asset, false);
                     } catch {
                        const ticketAlbums = await MediaLibrary.getAlbumsAsync();
                        const ticketAlbum = ticketAlbums.find(album => album.title === 'Ticket PDFs');
                        if (ticketAlbum) {
                           await MediaLibrary.addAssetsToAlbumAsync([asset], ticketAlbum, false);
                        }
                     }
                  }
               }
               savedToDownloads = true;
            } catch (saveError: any) {
               // PDF is still saved in document directory even if media library save fails
               console.error('[TicketDetail] Could not save to media library:', saveError?.message);
            }
         }

         // Clean up temporary QR code file
         try {
            await FileSystem.deleteAsync(tempQrFileUri, { idempotent: true });
         } catch (cleanupError) {
            // Ignore cleanup errors
         }

         const locationMessage = Platform.OS === 'android'
            ? (savedToDownloads ? 'Downloads folder' : 'App Documents folder')
            : (savedToDownloads ? 'Files app / Downloads folder' : 'App Documents folder');
         
         Alert.alert(
            'PDF Generated Successfully! ✅',
            `Your ticket PDF has been saved.\n\nEvent: ${ticket.eventTitle}\nFile: ${pdfFileName}\n\nLocation: ${locationMessage}`,
            [{ text: 'OK' }]
         );
      } catch (error: any) {
         console.error('[TicketDetail] PDF generation error:', error);
         Alert.alert(
            'PDF Generation Failed',
            error.message || 'Failed to generate ticket PDF. Please check your internet connection and try again.',
            [{ text: 'OK' }]
         );
      } finally {
         setDownloading(false);
      }
   };

   // Share ticket
   const handleShare = async () => {
      if (!ticket.qrCode) {
         Alert.alert('Error', 'QR code is not available for this ticket.');
         return;
      }

      try {
         setSharing(true);
         const qrCodeUrl = getQrCodeUrl();
         
         // Share the QR code image URL and ticket details
         const shareMessage = `Check out my ticket for ${ticket.eventTitle}!\n\n` +
            `Date: ${ticket.date}\n` +
            `Location: ${ticket.location}\n` +
            `Ticket ID: ${ticket.id}\n` +
            `QR Code: ${qrCodeUrl}`;

         const result = await Share.share({
            message: shareMessage,
            url: qrCodeUrl,
            title: `Share Ticket: ${ticket.eventTitle}`,
         });

         if (result.action === Share.sharedAction) {
            if (result.activityType) {
               // Shared with activity type
               console.log('[TicketDetail] Shared with activity type:', result.activityType);
            } else {
               // Shared
               console.log('[TicketDetail] Shared successfully');
            }
         } else if (result.action === Share.dismissedAction) {
            // User dismissed the share sheet
            console.log('[TicketDetail] Share dismissed');
         }
      } catch (error: any) {
         console.error('[TicketDetail] Share error:', error);
         Alert.alert(
            'Share Failed',
            error.message || 'Failed to share ticket. Please try again.',
            [{ text: 'OK' }]
         );
      } finally {
         setSharing(false);
      }
   };

   return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
         <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
               <Ionicons name="chevron-back" size={28} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Your Ticket</Text>
            <TouchableOpacity style={styles.iconButton}>
               <Ionicons name="settings-outline" size={24} color={colors.text} />
            </TouchableOpacity>
         </View>

         <ScrollView 
            contentContainerStyle={styles.scrollContent} 
            showsVerticalScrollIndicator={false}
         >
            {/* Valid Badge */}
            <View style={styles.badgeContainer}>
               <View style={[styles.validBadge, { borderColor: colors.success, shadowColor: colors.success }]}>
                  <MaterialIcons name="verified-user" size={16} color={colors.success} style={{ marginRight: 5 }} />
                  <Text style={[styles.validText, { color: colors.success }]}>VALID</Text>
               </View>
            </View>

            {/* QR Code Section */}
            <View style={styles.qrContainer}>
               <View style={[styles.qrFrame, { borderColor: colors.primary, shadowColor: colors.primary }]}>
                  <View style={[styles.qrInner, { borderColor: colors.primary }]}>
                     {ticket.qrCode ? (
                        <>
                           {qrLoading && (
                              <View style={styles.qrCodeLoading}>
                                 <ActivityIndicator size="large" color={colors.primary} />
                              </View>
                           )}
                           {qrError ? (
                              <View style={[styles.qrCodePlaceholder, { backgroundColor: colors.inputBackground }]}>
                                 <MaterialIcons name="error-outline" size={60} color={colors.error || '#ff4444'} />
                                 <Text style={[styles.qrCodePlaceholderText, { color: colors.textSecondary }]}>
                                    Failed to load QR Code
                                 </Text>
                              </View>
                           ) : (
                              <Image
                                 source={{ uri: getQrCodeUrl() }}
                                 style={[styles.qrCode, { opacity: qrLoading ? 0 : 1 }]}
                                 resizeMode="contain"
                                 onLoadStart={() => {
                                    setQrLoading(true);
                                    setQrError(false);
                                 }}
                                 onLoadEnd={() => setQrLoading(false)}
                                 onError={() => {
                                    setQrLoading(false);
                                    setQrError(true);
                                 }}
                              />
                           )}
                        </>
                     ) : (
                        <View style={[styles.qrCodePlaceholder, { backgroundColor: colors.inputBackground }]}>
                           <MaterialIcons name="qr-code-scanner" size={80} color={colors.textSecondary} />
                           <Text style={[styles.qrCodePlaceholderText, { color: colors.textSecondary }]}>
                              QR Code Not Available
                           </Text>
                        </View>
                     )}
                  </View>
               </View>
               {ticket.qrCode && (
                  <Text style={[styles.qrTokenText, { color: colors.textSecondary }]}>
                     {ticket.qrCode}
                  </Text>
               )}
            </View>

            {/* Event Title */}
            <Text style={[styles.eventTitle, { color: colors.text }]}>
               {ticket.eventTitle?.toUpperCase() || 'CYBERPUNK 2077 LIVE CONCERT'}
            </Text>

            {/* Details Card */}
            <View style={[styles.detailsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
               {/* Date */}
               <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
                  <View style={[styles.iconBox, { backgroundColor: 'rgba(0, 255, 255, 0.1)' }]}>
                     <Ionicons name="calendar" size={20} color={colors.primary} />
                  </View>
                  <Text style={[styles.detailText, { color: colors.text }]}>
                     {ticket.date || 'NOV 10, 2077 | 9:00 PM'}
                  </Text>
               </View>

               {/* Location */}
               <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
                  <View style={[styles.iconBox, { backgroundColor: 'rgba(0, 255, 255, 0.1)' }]}>
                     <Ionicons name="location" size={20} color={colors.primary} />
                  </View>
                  <Text style={[styles.detailText, { color: colors.text }]}>
                     {ticket.location || 'NIGHT CITY ARENA | District 7'}
                  </Text>
               </View>

               {/* Seat */}
               <View style={styles.detailRow}>
                  <View style={[styles.iconBox, { backgroundColor: 'rgba(0, 255, 255, 0.1)' }]}>
                     <MaterialIcons name="event-seat" size={20} color={colors.primary} />
                  </View>
                  <View>
                     <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Section / Row / Seat</Text>
                     <Text style={[styles.detailText, { color: colors.text }]}>
                        {ticket.seat || 'BLOCK C / ROW 12 / SEAT 42'}
                     </Text>
                  </View>
               </View>
            </View>

            {/* Action Buttons */}
            <TouchableOpacity 
               activeOpacity={0.8} 
               style={styles.downloadButtonContainer}
               onPress={handleDownload}
               disabled={downloading || !ticket.qrCode}
            >
               <LinearGradient
                  colors={[colors.primary, '#0099ff']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.downloadButton}
               >
                  {downloading ? (
                     <ActivityIndicator size="small" color="#fff" style={{ marginRight: 10 }} />
                  ) : (
                     <Ionicons name="download-outline" size={24} color="#fff" style={{ marginRight: 10 }} />
                  )}
                  <Text style={styles.downloadButtonText}>
                     {downloading ? 'Downloading...' : 'Download Ticket'}
                  </Text>
               </LinearGradient>
            </TouchableOpacity>

            <View style={styles.secondaryActions}>
               <TouchableOpacity 
                  style={[
                     styles.secondaryButton, 
                     { 
                        borderColor: colors.border, 
                        backgroundColor: colors.surface,
                        opacity: (sharing || !ticket.qrCode) ? 0.6 : 1
                     }
                  ]}
                  onPress={handleShare}
                  disabled={sharing || !ticket.qrCode}
               >
                  {sharing ? (
                     <ActivityIndicator size="small" color={colors.text} style={{ marginRight: 8 }} />
                  ) : (
                     <Ionicons name="share-outline" size={20} color={colors.text} style={{ marginRight: 8 }} />
                  )}
                  <Text style={[styles.secondaryButtonText, { color: colors.text }]}>
                     {sharing ? 'Sharing...' : 'Share'}
                  </Text>
               </TouchableOpacity>
            </View>

         </ScrollView>
      </SafeAreaView>
   );
};

const styles = StyleSheet.create({
   container: {
      flex: 1,
   },
   header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 15,
   },
   headerTitle: {
      fontSize: 18,
      fontWeight: 'bold',
   },
   iconButton: {
      padding: 5,
   },
   scrollContent: {
      padding: 20,
      alignItems: 'center',
   },
   badgeContainer: {
      marginBottom: 30,
   },
   validBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      backgroundColor: 'rgba(0, 255, 0, 0.1)', // Subtle green tint
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 10,
      elevation: 5,
   },
   validText: {
      fontWeight: 'bold',
      fontSize: 14,
      letterSpacing: 1,
   },
   qrContainer: {
      marginBottom: 30,
      alignItems: 'center',
      justifyContent: 'center',
   },
   qrFrame: {
      width: 280,
      height: 280,
      borderRadius: 20,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#000', // Dark background for contrast
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 20,
      elevation: 15,
   },
   qrInner: {
      width: 240,
      height: 240,
      borderRadius: 15,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderStyle: 'dashed',
   },
   qrCode: {
      width: 200,
      height: 200,
   },
   qrCodeLoading: {
      position: 'absolute',
      width: 200,
      height: 200,
      justifyContent: 'center',
      alignItems: 'center',
   },
   qrCodePlaceholder: {
      width: 200,
      height: 200,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
   },
   qrCodePlaceholderText: {
      marginTop: 10,
      fontSize: 12,
      textAlign: 'center',
   },
   qrTokenText: {
      marginTop: 10,
      fontSize: 10,
      fontFamily: 'monospace',
      textAlign: 'center',
      letterSpacing: 1,
   },
   eventTitle: {
      fontSize: 24,
      fontWeight: '900',
      textAlign: 'center',
      marginBottom: 30,
      letterSpacing: 1,
      lineHeight: 32,
   },
   detailsCard: {
      width: '100%',
      borderRadius: 20,
      borderWidth: 1,
      padding: 20,
      marginBottom: 30,
   },
   detailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 15,
      borderBottomWidth: 1,
      borderBottomColor: 'transparent', // Will be overridden
   },
   iconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 15,
   },
   detailText: {
      fontSize: 16,
      fontWeight: '600',
      flex: 1,
   },
   subLabel: {
      fontSize: 12,
      marginBottom: 4,
   },
   downloadButtonContainer: {
      width: '100%',
      marginBottom: 20,
      shadowColor: '#00ffff',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 15,
      elevation: 10,
   },
   downloadButton: {
      flexDirection: 'row',
      width: '100%',
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
   },
   downloadButtonText: {
      color: '#fff',
      fontSize: 18,
      fontWeight: 'bold',
   },
   secondaryActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      width: '100%',
      gap: 15,
   },
   secondaryButton: {
      flex: 1,
      flexDirection: 'row',
      height: 50,
      borderRadius: 25,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
   },
   secondaryButtonText: {
      fontSize: 16,
      fontWeight: '600',
   },
});

export default TicketDetail;
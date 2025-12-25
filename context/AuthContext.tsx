import React, { createContext, useState, useContext, ReactNode, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiService } from '../services/api';
import { handleApiError, isValidationError } from '../utils/apiErrorHandler';
import { toast } from '../services/toast';

interface User {
    id: string;
    name: string;
    email: string;
    phone?: string;
    avatar?: string;
}

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string; isVerified?: boolean }>;
    signUp: (name: string, email: string, password: string, phone: string) => Promise<{ success: boolean; error?: string }>;
    signOut: () => Promise<void>;
    updateProfile: (name: string, avatar: string) => Promise<boolean>;
    refreshUser: () => Promise<void>;
    isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Check if user is already logged in
        checkAuthStatus();
    }, []);

    const checkAuthStatus = async () => {
        try {
            // First check if we have a stored token (source of truth for authentication)
            const token = await AsyncStorage.getItem('TOKEN');
            
            if (token) {
                // Token exists, verify it by calling getCurrentUser()
                const response = await apiService.user.getCurrentUser();
                if (response.success && response.data) {
                    // Handle different response structures
                    let userData = response.data;
                    
                    // If response has 'content' field (API Gateway format), extract it
                    if (userData && typeof userData === 'object' && 'content' in userData && userData.content) {
                        userData = userData.content;
                    }
                    
                    // If response has 'data' field, extract it
                    if (userData && typeof userData === 'object' && 'data' in userData && userData.data) {
                        userData = userData.data;
                    }
                    
                    // Token is valid, restore user state
                    const user: User = {
                        id: userData.id?.toString() || '',
                        name: userData.name || '',
                        email: userData.email || '',
                        phone: userData.phone,
                        avatar: userData.avatar,
                    };
                    await AsyncStorage.setItem('user', JSON.stringify(user));
                    setUser(user);
                } else {
                    // Token is invalid, clear all auth data
                    await AsyncStorage.removeItem('user');
                    await AsyncStorage.removeItem('TOKEN');
                    await apiService.removeToken();
                    setUser(null);
                }
            } else {
                // No token found, clear any stale user data
                await AsyncStorage.removeItem('user');
                setUser(null);
            }
        } catch (error) {
            console.error('Error checking auth status:', error);
            // On network error, check if we have a token
            // If token exists but network fails, keep user logged in locally
            // If no token, clear user data
            const token = await AsyncStorage.getItem('TOKEN');
            if (!token) {
                await AsyncStorage.removeItem('user');
                setUser(null);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const signIn = async (email: string, password: string): Promise<{ success: boolean; error?: string; isVerified?: boolean }> => {
        try {
            // Use the new login endpoint (POST /api/v1/auth/login)
            // Token is automatically saved by auth.ts login() method
            const response = await apiService.login(email, password);
            
            if (response.success && response.data) {
                // Extract data from nested content structure if present
                const loginData = response.data?.content || response.data;
                // LoginResponseDTO: { token, userId, username, role }
                const userId = loginData.userId?.toString() || loginData.userId;
                
                // Fetch full user details using getCurrentUser() (GET /api/v1/user)
                // Token is already saved and will be automatically attached
                const userResponse = await apiService.user.getCurrentUser();
                
                if (userResponse.success && userResponse.data) {
                    // Handle different response structures
                    let userData = userResponse.data;
                    
                    // If response has 'content' field (API Gateway format), extract it
                    if (userData && typeof userData === 'object' && 'content' in userData && userData.content) {
                        userData = userData.content;
                    }
                    
                    // If response has 'data' field, extract it
                    if (userData && typeof userData === 'object' && 'data' in userData && userData.data) {
                        userData = userData.data;
                    }
                    
                    const isVerified = userData.isVerified ?? userData.verified ?? true; // Default to true if not specified
                    
                    const user: User = {
                        id: userId,
                        name: userData.name || loginData.username || '',
                        email: userData.email || email,
                        phone: userData.phone,
                        avatar: userData.avatar || `https://api.dicebear.com/7.x/notionists/png?seed=${userData.name || loginData.username}&backgroundColor=3b82f6`,
                    };
                    
                    await AsyncStorage.setItem('user', JSON.stringify(user));
                    setUser(user);
                    return { success: true, isVerified };
                } else {
                    // If user fetch fails, use login response data
                    // Assume verified if we can't fetch user data (since login succeeded)
                    const user: User = {
                        id: userId,
                        name: loginData.username || '',
                        email: email,
                        avatar: `https://api.dicebear.com/7.x/notionists/png?seed=${loginData.username}&backgroundColor=3b82f6`,
                    };
                    
                    await AsyncStorage.setItem('user', JSON.stringify(user));
                    setUser(user);
                    return { success: true, isVerified: true }; // Default to verified if login succeeded
                }
            }
            
            // Check if error is about unverified account
            const status = response.data?._status;
            const errorMessage = handleApiError(response.data || response, status, false); // Don't show toast, let SignIn handle it
            
            // Check if the error message indicates unverified account
            // Backend returns: "Not verified account, please verify your account!" with HTTP 500
            const errorMsgLower = errorMessage.toLowerCase();
            const isUnverifiedError = 
                errorMsgLower.includes('not verified') ||
                errorMsgLower.includes('verify your account') ||
                errorMsgLower.includes('unverified') ||
                errorMsgLower.includes('account not verified') ||
                (status === 500 && errorMsgLower.includes('verify'));
            
            if (isUnverifiedError) {
                // Return success: false but indicate it's an unverified account
                return { 
                    success: false, 
                    error: errorMessage,
                    isVerified: false
                };
            }
            
            return { 
                success: false, 
                error: errorMessage
            };
        } catch (error: any) {
            // Network/system errors
            const errorMessage = handleApiError(error, undefined, false); // Don't show toast, let SignIn handle it
            
            // Check if error message indicates unverified account
            // Backend returns: "Not verified account, please verify your account!" with HTTP 500
            const errorMsgLower = errorMessage.toLowerCase();
            const isUnverifiedError = 
                errorMsgLower.includes('not verified') ||
                errorMsgLower.includes('verify your account') ||
                errorMsgLower.includes('unverified') ||
                errorMsgLower.includes('account not verified') ||
                errorMsgLower.includes('verify');
            
            if (isUnverifiedError) {
                return { 
                    success: false, 
                    error: errorMessage,
                    isVerified: false
                };
            }
            
            return { 
                success: false, 
                error: errorMessage
            };
        }
    };

    const signUp = async (name: string, email: string, password: string, phone: string): Promise<{ success: boolean; error?: string }> => {
        try {
            // Use the new register endpoint (POST /api/v1/auth/register)
            // Request: { name, password, email, phone }
            const response = await apiService.register(name, password, email, phone);
            
            if (response.success) {
                // Registration successful - return success immediately
                // User will verify account via OTP, then login
                return { success: true };
            }
            
            // Handle API error with user-friendly toast notification
            const status = response.data?._status;
            const errorMessage = handleApiError(response.data || response, status, false); // Don't show toast here, handle specific cases
            
            // Check for email already use error
            const errorMsgLower = errorMessage.toLowerCase();
            if (errorMsgLower.includes('email') && 
                (errorMsgLower.includes('already') || 
                 errorMsgLower.includes('duplicate') ||
                 errorMsgLower.includes('use') ||
                 errorMsgLower.includes('registered'))) {
                toast.error('Email already in use. Please use a different email.');
            } else {
                // Show toast for other validation errors
                handleApiError(response.data || response, status, true);
            }
            
            return { 
                success: false, 
                error: errorMessage
            };
        } catch (error: any) {
            // Network/system errors
            const errorMessage = handleApiError(error, undefined, true);
            return { 
                success: false, 
                error: errorMessage
            };
        }
    };

    const updateProfile = async (name: string, avatar: string): Promise<boolean> => {
        try {
            if (!user) return false;

            const response = await apiService.updateProfile(name, avatar);
            
            if (response.success && response.data) {
                const updatedUser: User = {
                    id: user.id,
                    name: response.data.name || name,
                    email: response.data.email || user.email,
                    phone: response.data.phone || user.phone,
                    avatar: response.data.avatar || avatar,
                };

                await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
                setUser(updatedUser);
                return true;
            }
            
            return false;
        } catch (error) {
            console.error('Update profile error:', error);
            return false;
        }
    };

    const signOut = async () => {
        try {
            await apiService.signOut();
            await AsyncStorage.removeItem('user');
            await AsyncStorage.removeItem('TOKEN');
            setUser(null);
        } catch (error) {
            console.error('Sign out error:', error);
            // Even if API call fails, clear local data
            await AsyncStorage.removeItem('user');
            await AsyncStorage.removeItem('TOKEN');
            setUser(null);
        }
    };

    const refreshUser = async () => {
        try {
            // Use getCurrentUser() which automatically uses the token
            const response = await apiService.user.getCurrentUser();
            if (response.success && response.data) {
                // Handle different response structures
                // Response might be: { code, content: {...}, message } or direct user data
                let userData = response.data;
                
                // If response has 'content' field (API Gateway format), extract it
                if (userData && typeof userData === 'object' && 'content' in userData && userData.content) {
                    userData = userData.content;
                }
                
                // If response has 'data' field, extract it
                if (userData && typeof userData === 'object' && 'data' in userData && userData.data) {
                    userData = userData.data;
                }
                
                const updatedUser: User = {
                    id: userData.id?.toString() || user?.id || '',
                    name: userData.name || user?.name || '',
                    email: userData.email || user?.email || '',
                    phone: userData.phone || user?.phone,
                    avatar: userData.avatar || user?.avatar,
                };
                await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
                setUser(updatedUser);
                console.log('[AuthContext] User data refreshed successfully', { name: updatedUser.name, email: updatedUser.email });
            } else {
                console.warn('[AuthContext] Failed to refresh user data:', response.error);
            }
        } catch (error) {
            console.error('[AuthContext] Error refreshing user data:', error);
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            isLoading,
            signIn,
            signUp,
            signOut,
            updateProfile,
            refreshUser,
            isAuthenticated: !!user
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

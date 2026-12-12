import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ImageBackground, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Car, ShieldCheck } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { authApi, storeAuthTokens } from '../services/authService';

interface LoginScreenProps {
  onLoginSuccess: () => void;
}

type LoginStep = 'phone' | 'otp' | 'profile' | 'passwordSetup';
type AuthMode = 'otp' | 'password';
const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
  const [step, setStep] = useState<LoginStep>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [phoneProofToken, setPhoneProofToken] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('otp');
  const [forgotPassword, setForgotPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const submissionLocked = useRef(false);
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setInterval(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const phoneError = useMemo(() => {
    const digits = phoneNumber.replace(/\D/g, '');
    if (!digits) return 'Mobile number is required';
    if (!/^[6-9]\d{9}$/.test(digits)) return 'Enter a valid 10-digit Indian mobile number';
    return '';
  }, [phoneNumber]);

  const otpError = useMemo(() => {
    if (!otp) return 'OTP is required';
    if (!/^\d{6}$/.test(otp)) return 'Enter the 6-digit OTP';
    return '';
  }, [otp]);

  const profileError = useMemo(() => {
    if (fullName.trim().length < 2) return 'Enter your full name';
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return 'Enter a valid email';
    if (password && password.length < 8) return 'Password must be at least 8 characters';
    if (password && password !== confirmPassword) return 'Passwords do not match';
    return '';
  }, [confirmPassword, email, fullName, password]);

  const sendOtp = async () => {
    if (submissionLocked.current) return;
    setError('');
    if (phoneError) {
      setError(phoneError);
      return;
    }

    submissionLocked.current = true;
    setLoading(true);
    try {
      const response = await authApi.sendOtp(phoneNumber.replace(/\D/g, ''));
      setDevOtp(typeof response?.devOtp === 'string' ? response.devOtp : '');
      setOtp('');
      setStep('otp');
      setResendSeconds(60);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Unable to send OTP');
    } finally {
      submissionLocked.current = false;
      setLoading(false);
    }
  };

  const passwordLogin = async () => {
    if (submissionLocked.current) return;
    setError('');
    if (phoneError) {
      setError(phoneError);
      return;
    }
    if (password.length < 6) {
      setError('Enter your password');
      return;
    }

    submissionLocked.current = true;
    setLoading(true);
    try {
      const result = await authApi.login(phoneNumber.replace(/\D/g, ''), password);
      await storeAuthTokens(result.accessToken, result.refreshToken, result.user);
      onLoginSuccess();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Password login failed');
    } finally {
      submissionLocked.current = false;
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (submissionLocked.current) return;
    setError('');
    if (otpError) {
      setError(otpError);
      return;
    }

    submissionLocked.current = true;
    setLoading(true);
    try {
      const result = await authApi.verifyOtp(phoneNumber.replace(/\D/g, ''), otp);
      if (forgotPassword) {
        if (result.profileRequired) {
          setError('No existing account found for this mobile number');
          return;
        }
        await storeAuthTokens(result.accessToken, result.refreshToken, result.user);
        setPassword('');
        setConfirmPassword('');
        setStep('passwordSetup');
        return;
      }
      if (result.profileRequired && result.phoneProofToken) {
        setPhoneProofToken(result.phoneProofToken);
        setStep('profile');
        return;
      }
      await storeAuthTokens(result.accessToken, result.refreshToken, result.user);
      onLoginSuccess();
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : 'OTP verification failed');
    } finally {
      submissionLocked.current = false;
      setLoading(false);
    }
  };

  const completeProfile = async () => {
    if (submissionLocked.current) return;
    setError('');
    if (profileError) {
      setError(profileError);
      return;
    }

    submissionLocked.current = true;
    setLoading(true);
    try {
      const result = await authApi.completePhoneAuth(phoneProofToken, {
        fullName: fullName.trim(),
        email: email.trim() || undefined,
      });
      await storeAuthTokens(result.accessToken, result.refreshToken, result.user);
      if (password.length >= 8) {
        if (password !== confirmPassword) {
          setError('Passwords do not match');
          return;
        }
        await authApi.setPassword(password);
      }
      onLoginSuccess();
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : 'Unable to complete login');
    } finally {
      submissionLocked.current = false;
      setLoading(false);
    }
  };

  const setUpPassword = async () => {
    if (submissionLocked.current) return;
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    submissionLocked.current = true;
    setLoading(true);
    try {
      await authApi.setPassword(password);
      onLoginSuccess();
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : 'Unable to set password');
    } finally {
      submissionLocked.current = false;
      setLoading(false);
    }
  };

  const maskedPhone = phoneNumber.length === 10
    ? `+91 ${phoneNumber.slice(0, 2)}•••••${phoneNumber.slice(-3)}`
    : '+91 ••••••••••';

  const changeNumber = () => {
    setStep('phone');
    setDevOtp('');
    setAuthMode('otp');
    setForgotPassword(false);
    setOtp('');
    setPhoneProofToken('');
    setError('');
    setResendSeconds(0);
  };

  return (
    <ImageBackground
      source={require('../../assets/images/login-workshop-bg.webp')}
      resizeMode="cover"
      style={styles.background}
    >
      <View style={styles.backgroundOverlay}>
        <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={[styles.content, isWide && styles.contentWide]} keyboardShouldPersistTaps="handled">
            <View style={[styles.card, isWide && styles.cardWide]}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}><Car size={22} color="#ffffff" strokeWidth={2.2} /></View>
            <View>
              <Text style={styles.brandName}>M ENTERPRISES</Text>
              <Text style={styles.brandTagline}>Vehicle care</Text>
            </View>
          </View>
          <Text style={styles.header}>{step === 'phone' ? 'Welcome back' : step === 'otp' ? 'Verify your mobile number' : step === 'passwordSetup' ? 'Set your password' : 'Complete your profile'}</Text>
          <Text style={styles.subtitle}>
            {step === 'phone'
              ? 'Your vehicle care, just a step away.'
              : step === 'otp'
                ? `Enter the 6-digit code sent to ${maskedPhone}`
                : step === 'passwordSetup'
                  ? 'Create a password for quicker sign-in.'
                  : 'Just one more step to get started.'}
          </Text>

          {step === 'phone' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Mobile number</Text>
                <View style={[styles.phoneInput, phoneError && phoneNumber ? styles.inputError : null]}>
                  <Text style={styles.countryCode}>+91</Text>
                  <TextInput
                    value={phoneNumber}
                    onChangeText={(value) => setPhoneNumber(value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter 10-digit mobile number"
                    placeholderTextColor="#94a3b8"
                    style={styles.phoneTextInput}
                    keyboardType="number-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    maxLength={10}
                  />
                </View>
                {phoneError && phoneNumber ? <Text style={styles.errorText}>{phoneError}</Text> : null}
              </View>

              {authMode === 'otp' ? (
                <>
                  <TouchableOpacity style={[styles.button, (loading || phoneError !== '') ? styles.buttonDisabled : null]} onPress={() => void sendOtp()} disabled={loading || phoneError !== ''}>
                    {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Continue with OTP</Text>}
                  </TouchableOpacity>
                  <View style={styles.orRow}><View style={styles.orLine} /><Text style={styles.orText}>OR</Text><View style={styles.orLine} /></View>
                  <TouchableOpacity style={styles.secondaryButton} onPress={() => { setAuthMode('password'); setPassword(''); setError(''); }}>
                    <Text style={styles.secondaryButtonText}>Login with password</Text>
                  </TouchableOpacity>
                  <View style={styles.securityNote}>
                    <ShieldCheck size={15} color="#64748b" />
                    <Text style={styles.securityText}>Secure sign-in. We never share your mobile number.</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Password</Text>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Enter your password"
                      placeholderTextColor="#94a3b8"
                      style={styles.input}
                      secureTextEntry
                      autoCapitalize="none"
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.button, (loading || phoneError !== '' || password.length < 6) ? styles.buttonDisabled : null]}
                    onPress={() => void passwordLogin()}
                    disabled={loading || phoneError !== '' || password.length < 6}
                  >
                    {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Login</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.forgotButton}
                    onPress={() => { setForgotPassword(true); setAuthMode('otp'); setPassword(''); setError(''); void sendOtp(); }}
                    disabled={phoneError !== '' || loading}
                  >
                    <Text style={styles.forgotButtonText}>Forgot password?</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondaryButton} onPress={() => { setAuthMode('otp'); setPassword(''); setError(''); }}>
                    <Text style={styles.secondaryButtonText}>Back to OTP login</Text>
                  </TouchableOpacity>
                </>
              )}
            </>
          ) : null}

          {step === 'otp' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>One-time password</Text>
                <TextInput
                  value={otp}
                  onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  placeholderTextColor="#94a3b8"
                  style={[styles.input, styles.otpInput, otpError && otp ? styles.inputError : null]}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  maxLength={6}
                />
                {otpError && otp ? <Text style={styles.errorText}>{otpError}</Text> : null}
                {devOtp ? (
                  <View style={styles.devOtpRow}>
                    <Text style={styles.devOtpLabel}>Development OTP (Testing Only)</Text>
                    <Text style={styles.devOtpValue}>{devOtp}</Text>
                    <TouchableOpacity
                      style={styles.copyOtpButton}
                      onPress={() => void Clipboard.setStringAsync(devOtp)}
                      accessibilityRole="button"
                      accessibilityLabel="Copy development OTP"
                    >
                      <Text style={styles.copyOtpText}>Copy</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
              <TouchableOpacity style={[styles.button, (loading || otp.length !== 6) ? styles.buttonDisabled : null]} onPress={() => void verifyOtp()} disabled={loading || otp.length !== 6}>
                {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Verify & Continue</Text>}
              </TouchableOpacity>
              <View style={styles.otpActions}>
                <TouchableOpacity onPress={changeNumber} disabled={loading}><Text style={styles.linkText}>Change mobile number</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => void sendOtp()} disabled={loading || resendSeconds > 0}>
                  <Text style={[styles.linkText, resendSeconds > 0 && styles.linkDisabled]}>
                    {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend OTP'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {step === 'profile' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Enter your full name"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                  autoCapitalize="words"
                  returnKeyType="done"
                />
                {fullName.length > 0 && fullName.trim().length < 2 ? <Text style={styles.errorText}>Enter at least 2 characters</Text> : null}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email (optional)</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Set password (optional)</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                  secureTextEntry
                  autoCapitalize="none"
                />
              </View>
              {password.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Confirm password</Text>
                  <TextInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Confirm password"
                    placeholderTextColor="#94a3b8"
                    style={styles.input}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.button, (loading || fullName.trim().length < 2 || (password.length > 0 && (password.length < 8 || password !== confirmPassword))) ? styles.buttonDisabled : null]}
                onPress={() => void completeProfile()}
                disabled={loading || fullName.trim().length < 2 || (password.length > 0 && (password.length < 8 || password !== confirmPassword))}
              >
                {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Continue</Text>}
              </TouchableOpacity>
              <Text style={styles.optionalPasswordText}>Password is optional. You can continue with OTP only.</Text>
            </>
          ) : null}

          {step === 'passwordSetup' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>New password</Text>
                <TextInput value={password} onChangeText={setPassword} placeholder="At least 8 characters" placeholderTextColor="#94a3b8" style={styles.input} secureTextEntry />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm password</Text>
                <TextInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Confirm password" placeholderTextColor="#94a3b8" style={styles.input} secureTextEntry />
              </View>
              <TouchableOpacity
                style={[styles.button, (loading || password.length < 8 || password !== confirmPassword) ? styles.buttonDisabled : null]}
                onPress={() => void setUpPassword()}
                disabled={loading || password.length < 8 || password !== confirmPassword}
              >
                {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Set password</Text>}
              </TouchableOpacity>
            </>
          ) : null}

          {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  background: { flex: 1, width: '100%', height: '100%' },
  backgroundOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  contentWide: { paddingHorizontal: 48, paddingVertical: 40 },
  card: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: '#ffffff', borderRadius: 16, padding: 24, shadowColor: '#0f172a', shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 6, borderWidth: 1, borderColor: '#e2e8f0' },
  cardWide: { padding: 36 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 24 },
  brandMark: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#2563eb', alignItems: 'center', justifyContent: 'center' },
  brandName: { color: '#0f172a', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  brandTagline: { color: '#64748b', fontSize: 11, marginTop: 2 },
  header: { fontSize: 26, lineHeight: 34, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#64748b', marginBottom: 24, lineHeight: 22 },
  fieldGroup: { marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '700', color: '#475569', marginBottom: 8 },
  input: { backgroundColor: '#f8fafc', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: '#e2e8f0', color: '#0f172a' },
  inputError: { borderColor: '#ef4444' },
  phoneInput: { height: 56, flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1' },
  countryCode: { paddingHorizontal: 14, borderRightWidth: 1, borderRightColor: '#e2e8f0', color: '#0f172a', fontWeight: '700' },
  phoneTextInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, color: '#0f172a' },
  otpInput: { height: 58, fontSize: 22, fontWeight: '800', letterSpacing: 10, textAlign: 'center', borderRadius: 10 },
  devOtpRow: { minHeight: 42, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#dbeafe', borderRadius: 9, backgroundColor: '#eff6ff', paddingHorizontal: 10 },
  devOtpLabel: { color: '#64748b', fontSize: 12 },
  devOtpValue: { flex: 1, color: '#1e40af', fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  copyOtpButton: { minHeight: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: '#2563eb', paddingHorizontal: 10 },
  copyOtpText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },

  errorText: { color: '#dc2626', marginTop: 8, fontSize: 13 },
  errorBanner: { color: '#dc2626', backgroundColor: '#fee2e2', borderRadius: 14, padding: 14, marginTop: 16 },
  button: { height: 54, backgroundColor: '#2563eb', borderRadius: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonDisabled: { backgroundColor: '#cbd5e1' },
  buttonText: { color: '#ffffff', fontWeight: '800', fontSize: 16 },
  securityNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 14 },
  securityText: { color: '#64748b', fontSize: 12, textAlign: 'center' },
  otpActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 18 },
  orRow: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: '#e2e8f0' },
  orText: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  secondaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, backgroundColor: '#ffffff' },
  secondaryButtonText: { color: '#334155', fontSize: 14, fontWeight: '700' },
  forgotButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  forgotButtonText: { color: '#2563eb', fontSize: 13, fontWeight: '700' },
  linkText: { color: '#2563eb', fontWeight: '700' },
  linkDisabled: { color: '#94a3b8' },
  profileDivider: { height: 1, backgroundColor: '#e2e8f0', marginTop: 22, marginBottom: 14 },
  optionalPasswordText: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: -8, marginBottom: 10 },
  secondaryLinkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  secondaryLinkText: { color: '#64748b', fontSize: 13, textAlign: 'center' },
  secondaryLinkAction: { color: '#2563eb', fontWeight: '700' },
  backButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  backButtonText: { color: '#475569', fontSize: 14, fontWeight: '700' },
});

export default LoginScreen;

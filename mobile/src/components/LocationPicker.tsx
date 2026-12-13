import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Location from 'expo-location';
import { Check, Crosshair, MapPin, Search, X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddressDetails, formatAddress } from '../services/customerAddressService';
import { GOOGLE_PLACES_API_KEY } from '../config/api';

type AddressLabel = 'Home' | 'Work' | 'Other';

export type LocationAddress = AddressDetails & {
  label?: string;
};

type LocationPickerProps = {
  visible: boolean;
  initialAddress?: Partial<LocationAddress>;
  onClose: () => void;
  onConfirm: (address: LocationAddress) => void;
  title?: string;
};

type AddressSuggestion = {
  placeId: string;
  text: string;
};

const emptyAddress: LocationAddress = {
  line1: '',
  label: 'Home',
};

const getComponent = (components: Array<{ longText?: string; shortText?: string; types?: string[] }>, type: string) =>
  components.find((component) => component.types?.includes(type))?.longText ?? '';

const uniqueParts = (...parts: string[]) => [...new Set(parts.map((part) => part.trim()).filter(Boolean))];

const LocationPicker = ({
  visible,
  initialAddress,
  onClose,
  onConfirm,
  title = 'Choose a location',
}: LocationPickerProps) => {
  const [address, setAddress] = useState<LocationAddress>(emptyAddress);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [loadingPlace, setLoadingPlace] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [searchError, setSearchError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [gpsLocationSelected, setGpsLocationSelected] = useState(false);
  const suggestionRequest = useRef<AbortController | null>(null);
  const placeRequest = useRef<AbortController | null>(null);

  const addressPreview = useMemo(() => formatAddress(address), [address]);

  useEffect(() => {
    if (!visible) return;
    const initial = { ...emptyAddress, ...initialAddress };
    setAddress(initial);
    setSearchText('');
    setSuggestions([]);
    setLocationError('');
    setSearchError('');
    setPermissionDenied(false);
    setLocationConfirmed(false);
    setGpsLocationSelected(false);
    setLoadingLocation(false);
    setLoadingSuggestions(false);
    setLoadingPlace(false);
  }, [visible]);

  useEffect(() => {
    if (visible) return;
    suggestionRequest.current?.abort();
    placeRequest.current?.abort();
    setLoadingSuggestions(false);
    setLoadingPlace(false);
  }, [visible]);

  useEffect(() => {
    suggestionRequest.current?.abort();
    if (!visible || !GOOGLE_PLACES_API_KEY || searchText.trim().length < 3) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      setSearchError('');
      return;
    }
    setLoadingSuggestions(false);

    const controller = new AbortController();
    suggestionRequest.current = controller;
    const timeout = setTimeout(() => {
      setLoadingSuggestions(true);
      setSearchError('');
      void fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
          'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
        },
        body: JSON.stringify({ input: searchText.trim(), includedRegionCodes: ['in'] }),
        signal: controller.signal,
      }).then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error?.message || 'Address search is unavailable.');
        const predictions = Array.isArray(payload.suggestions) ? payload.suggestions : [];
        setSuggestions(predictions.flatMap((item: {
          placePrediction?: { placeId?: string; text?: { text?: string } };
        }) => item.placePrediction?.placeId && item.placePrediction.text?.text
          ? [{ placeId: item.placePrediction.placeId, text: item.placePrediction.text.text }]
          : []));
      }).catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setSuggestions([]);
        setSearchError(error instanceof Error ? error.message : 'Address suggestions could not be loaded.');
      }).finally(() => {
        if (!controller.signal.aborted) setLoadingSuggestions(false);
      });
    }, 350);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [searchText, visible]);

  useEffect(() => () => {
    suggestionRequest.current?.abort();
    placeRequest.current?.abort();
  }, []);

  const updateAddressField = (field: keyof LocationAddress, value: string) => {
    setAddress((current) => ({
      ...current,
      [field]: value,
      formattedAddress: undefined,
      latitude: undefined,
      longitude: undefined,
    }));
    setLocationConfirmed(false);
    setGpsLocationSelected(false);
    setLocationError('');
  };

  const useCurrentLocation = async () => {
    setLoadingLocation(true);
    setLocationError('');
    setPermissionDenied(false);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setPermissionDenied(true);
        setLocationError('Location access is off. Allow location while using the app, or enter an address manually.');
        return;
      }

      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const latitude = current.coords.latitude;
      const longitude = current.coords.longitude;
      const [result] = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (!result) {
        throw new Error('A readable address could not be found at this location. Search or enter it manually.');
      }

      const houseNumber = result.streetNumber ?? '';
      const street = result.street ?? '';
      const line1 = uniqueParts(houseNumber, street).join(' ') || result.name || '';
      if (line1.trim().length < 3) {
        throw new Error('A readable street address could not be found. Search or enter it manually.');
      }
      const line2 = result.district ?? result.subregion ?? '';
      const nextAddress: LocationAddress = {
        ...address,
        formattedAddress: uniqueParts(line1, line2, result.city ?? '', result.region ?? '', result.postalCode ?? '', result.country ?? '').join(', '),
        houseNumber,
        street,
        line1,
        line2,
        city: result.city ?? result.subregion ?? '',
        state: result.region ?? '',
        postalCode: result.postalCode ?? '',
        country: result.country ?? '',
        latitude,
        longitude,
      };
      setAddress(nextAddress);
      setSearchText(nextAddress.formattedAddress ?? '');
      setSuggestions([]);
      setLocationConfirmed(true);
      setGpsLocationSelected(true);
    } catch (error) {
      setLocationError(error instanceof Error ? error.message : 'Unable to determine your current location.');
    } finally {
      setLoadingLocation(false);
    }
  };

  const selectSuggestion = async (suggestion: AddressSuggestion) => {
    placeRequest.current?.abort();
    const controller = new AbortController();
    placeRequest.current = controller;
    setLoadingPlace(true);
    setSearchError('');
    try {
      const response = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(suggestion.placeId)}`,
        {
          headers: {
            'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
            'X-Goog-FieldMask': 'formattedAddress,addressComponents,location',
          },
          signal: controller.signal,
        },
      );
      const place = await response.json();
      if (!response.ok) throw new Error(place.error?.message || 'Unable to load the selected address.');

      const components = Array.isArray(place.addressComponents) ? place.addressComponents : [];
      const houseNumber = getComponent(components, 'street_number');
      const street = getComponent(components, 'route');
      const line1 = uniqueParts(houseNumber, street).join(' ') || place.formattedAddress || '';
      const nextAddress: LocationAddress = {
        ...address,
        formattedAddress: place.formattedAddress ?? suggestion.text,
        houseNumber,
        street,
        line1,
        line2: getComponent(components, 'sublocality_level_1') || getComponent(components, 'neighborhood'),
        city: getComponent(components, 'locality')
          || getComponent(components, 'postal_town')
          || getComponent(components, 'administrative_area_level_2'),
        state: getComponent(components, 'administrative_area_level_1'),
        postalCode: getComponent(components, 'postal_code'),
        country: getComponent(components, 'country'),
        latitude: typeof place.location?.latitude === 'number' ? place.location.latitude : undefined,
        longitude: typeof place.location?.longitude === 'number' ? place.location.longitude : undefined,
      };
      if (nextAddress.line1.trim().length < 3) {
        throw new Error('The selected result does not include a street address. Enter the address manually.');
      }
      setAddress(nextAddress);
      setSearchText(nextAddress.formattedAddress ?? suggestion.text);
      setSuggestions([]);
      setLocationConfirmed(true);
      setGpsLocationSelected(false);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setSearchError(error instanceof Error ? error.message : 'Unable to load the selected address.');
    } finally {
      if (!controller.signal.aborted) setLoadingPlace(false);
    }
  };

  const confirmAddress = () => {
    const line1 = address.line1.trim();
    if (line1.length < 3) {
      setLocationError('Enter a building, street, or complete address before confirming.');
      return;
    }
    if (line1.length > 250) {
      setLocationError('Keep the first address line to 250 characters or fewer. Add remaining details in the area field.');
      return;
    }
    const formattedAddress = addressPreview || line1;
    if (formattedAddress.length > 500) {
      setLocationError('The complete address is too long. Shorten the address details before confirming.');
      return;
    }

    const hasCoordinates = typeof address.latitude === 'number' && typeof address.longitude === 'number';
    onConfirm({
      ...address,
      line1,
      formattedAddress,
      latitude: hasCoordinates ? address.latitude : undefined,
      longitude: hasCoordinates ? address.longitude : undefined,
    });
  };

  const openLocationSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setLocationError('Open your device settings and allow location while using the app, or enter an address manually.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.keyboardWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.subtitle}>Confirm the address before continuing.</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close location picker">
                <X size={20} color="#475569" />
              </Pressable>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Pressable
                style={({ pressed }) => [styles.currentLocationButton, pressed && styles.pressed]}
                onPress={() => void useCurrentLocation()}
                disabled={loadingLocation}
                accessibilityRole="button"
              >
                {loadingLocation ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Crosshair size={19} color="#FFFFFF" />}
                <Text style={styles.currentLocationText}>
                  {loadingLocation ? 'Finding your location…' : gpsLocationSelected ? 'Refresh Current Location' : 'Use Current Location'}
                </Text>
              </Pressable>

              {permissionDenied ? (
                <View style={styles.notice}>
                  <Text style={styles.noticeText}>{locationError}</Text>
                  <Pressable onPress={() => void openLocationSettings()} accessibilityRole="button">
                    <Text style={styles.noticeAction}>Open Settings</Text>
                  </Pressable>
                </View>
              ) : null}
              {locationError && !permissionDenied ? <Text style={styles.errorText}>{locationError}</Text> : null}

              <Text style={styles.sectionLabel}>Search address</Text>
              <View style={styles.searchBox}>
                <Search size={18} color="#64748b" />
                <TextInput
                  value={searchText}
                  onChangeText={(value) => {
                    placeRequest.current?.abort();
                    setLoadingPlace(false);
                    setSearchText(value);
                    setAddress((current) => ({
                      ...current,
                      formattedAddress: undefined,
                      latitude: undefined,
                      longitude: undefined,
                    }));
                    setLocationConfirmed(false);
                    setGpsLocationSelected(false);
                  }}
                  placeholder="Search an address"
                  placeholderTextColor="#94a3b8"
                  style={styles.searchInput}
                  returnKeyType="search"
                  accessibilityLabel="Search address"
                />
                {loadingSuggestions || loadingPlace ? <ActivityIndicator size="small" color="#2563eb" /> : null}
              </View>
              {!GOOGLE_PLACES_API_KEY ? (
                <Text style={styles.helperText}>
                  Address suggestions are not configured. Enter the address details below; no sample results are used.
                </Text>
              ) : null}
              {searchError ? <Text style={styles.errorText}>{searchError}</Text> : null}
              {suggestions.length > 0 ? (
                <View style={styles.suggestionList}>
                  {suggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion.placeId}
                      style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
                      onPress={() => void selectSuggestion(suggestion)}
                    >
                      <MapPin size={16} color="#2563eb" />
                      <Text style={styles.suggestionText}>{suggestion.text}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <Text style={styles.sectionLabel}>Address details</Text>
              <Text style={styles.fieldLabel}>Address label</Text>
              <View style={styles.labelRow}>
                {(['Home', 'Work', 'Other'] as AddressLabel[]).map((label) => {
                  const selected = (address.label ?? 'Home') === label;
                  return (
                    <Pressable
                      key={label}
                      style={[styles.labelChip, selected && styles.labelChipActive]}
                      onPress={() => setAddress((current) => ({ ...current, label }))}
                    >
                      {selected ? <Check size={14} color="#2563eb" /> : null}
                      <Text style={[styles.labelChipText, selected && styles.labelChipTextActive]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <AddressField label="House / building and street *" value={address.line1} onChangeText={(value) => updateAddressField('line1', value)} placeholder="Flat, building, street" maxLength={250} />
              <AddressField label="Area" value={address.line2 ?? ''} onChangeText={(value) => updateAddressField('line2', value)} placeholder="Area / locality" maxLength={250} />
              <AddressField label="Landmark" value={address.landmark ?? ''} onChangeText={(value) => updateAddressField('landmark', value)} placeholder="Nearby landmark (optional)" maxLength={250} />
              <View style={styles.fieldRow}>
                <AddressField label="City" value={address.city ?? ''} onChangeText={(value) => updateAddressField('city', value)} placeholder="City" containerStyle={styles.halfField} maxLength={100} />
                <AddressField label="State" value={address.state ?? ''} onChangeText={(value) => updateAddressField('state', value)} placeholder="State" containerStyle={styles.halfField} maxLength={100} />
              </View>
              <View style={styles.fieldRow}>
                <AddressField label="Postal code" value={address.postalCode ?? ''} onChangeText={(value) => updateAddressField('postalCode', value)} placeholder="Postal code" containerStyle={styles.halfField} maxLength={20} />
                <AddressField label="Country" value={address.country ?? ''} onChangeText={(value) => updateAddressField('country', value)} placeholder="Country" containerStyle={styles.halfField} maxLength={100} />
              </View>

              {addressPreview ? (
                <View style={styles.previewCard}>
                  <MapPin size={17} color="#2563eb" />
                  <View style={styles.previewCopy}>
                    <Text style={styles.previewTitle}>{locationConfirmed ? 'Selected location' : 'Address preview'}</Text>
                    <Text style={styles.previewText}>{addressPreview}</Text>
                    {typeof address.latitude === 'number' && typeof address.longitude === 'number' ? (
                      <Text style={styles.coordinateText}>GPS coordinates captured</Text>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable style={({ pressed }) => [styles.confirmButton, pressed && styles.pressed]} onPress={confirmAddress}>
                <Text style={styles.confirmText}>Confirm Location</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const AddressField = ({
  label,
  value,
  onChangeText,
  placeholder,
  containerStyle,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  containerStyle?: StyleProp<ViewStyle>;
  maxLength?: number;
}) => (
  <View style={[styles.field, containerStyle]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#94a3b8"
      style={styles.input}
      autoCapitalize="words"
      maxLength={maxLength}
    />
  </View>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  keyboardWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '94%', backgroundColor: '#f8fafc', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  headerCopy: { flex: 1 },
  title: { color: '#0f172a', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#64748b', fontSize: 13, marginTop: 4 },
  closeButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  scroll: { flex: 1 },
  content: { padding: 18, paddingBottom: 28 },
  currentLocationButton: { minHeight: 50, borderRadius: 14, backgroundColor: '#2563eb', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 14 },
  currentLocationText: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  pressed: { opacity: 0.82 },
  notice: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa' },
  noticeText: { color: '#9a3412', fontSize: 13, lineHeight: 19 },
  noticeAction: { color: '#1d4ed8', fontWeight: '800', marginTop: 8 },
  errorText: { color: '#b91c1c', fontSize: 13, lineHeight: 19, marginTop: 10 },
  sectionLabel: { color: '#0f172a', fontSize: 15, fontWeight: '800', marginTop: 20, marginBottom: 10 },
  searchBox: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 9 },
  searchInput: { flex: 1, minWidth: 0, color: '#0f172a', fontSize: 14, paddingVertical: 10 },
  helperText: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 8 },
  suggestionList: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 13, marginTop: 7, overflow: 'hidden' },
  suggestion: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  suggestionText: { color: '#334155', fontSize: 13, flex: 1 },
  fieldLabel: { color: '#475569', fontSize: 12, fontWeight: '700', marginBottom: 6 },
  labelRow: { flexDirection: 'row', gap: 9, marginBottom: 13 },
  labelChip: { minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff', paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 5 },
  labelChipActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  labelChipText: { color: '#475569', fontSize: 13, fontWeight: '700' },
  labelChipTextActive: { color: '#1d4ed8' },
  field: { marginBottom: 12 },
  fieldRow: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1, minWidth: 0 },
  input: { minHeight: 46, borderRadius: 11, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff', paddingHorizontal: 12, paddingVertical: 10, color: '#0f172a', fontSize: 14 },
  previewCard: { flexDirection: 'row', gap: 10, padding: 13, borderRadius: 14, backgroundColor: '#eff6ff', borderColor: '#bfdbfe', borderWidth: 1, marginTop: 5 },
  previewCopy: { flex: 1 },
  previewTitle: { color: '#1e3a8a', fontSize: 13, fontWeight: '800', marginBottom: 4 },
  previewText: { color: '#334155', fontSize: 13, lineHeight: 19 },
  coordinateText: { color: '#2563eb', fontSize: 11, fontWeight: '700', marginTop: 6 },
  footer: { paddingHorizontal: 18, paddingVertical: 12, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  confirmButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#2563eb' },
  confirmText: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
});

export default LocationPicker;

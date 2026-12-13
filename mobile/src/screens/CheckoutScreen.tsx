import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import LocationPicker, { LocationAddress } from '../components/LocationPicker';
import { AddressDetails, fetchSavedAddresses, formatAddress, SavedAddress } from '../services/customerAddressService';
import { orderService, OrderPartPayload } from '../services/orderService';
import { CartItem } from './CartScreen';
import { formatCurrency } from '../utils/currency';

interface CheckoutScreenProps {
  cartItems: CartItem[];
  onOrderPlaced: () => void;
  onBack: () => void;
}

const CheckoutScreen = ({ cartItems, onOrderPlaced, onBack }: CheckoutScreenProps) => {
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingAddressDetails, setShippingAddressDetails] = useState<AddressDetails | null>(null);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [addressLoadError, setAddressLoadError] = useState('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card'>('cash');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const submissionInProgress = useRef(false);

  const orderTotal = useMemo(() => cartItems.reduce((sum, item) => sum + item.part.sellingPrice * item.quantity, 0), [cartItems]);

  useEffect(() => {
    let active = true;
    void fetchSavedAddresses().then((addresses) => {
      if (!active) return;
      setSavedAddresses(addresses);
      const defaultAddress = addresses.find((address) => address.isDefault) ?? addresses[0];
      if (defaultAddress) {
        setShippingAddress(formatAddress(defaultAddress));
        setShippingAddressDetails(defaultAddress);
        setSelectedSavedAddressId(defaultAddress.id);
      }
    }).catch((error: unknown) => {
      if (active) setAddressLoadError(error instanceof Error ? error.message : 'Saved addresses are unavailable.');
    }).finally(() => {
      if (active) setLoadingAddresses(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePlaceOrder = async () => {
    if (submissionInProgress.current) return;

    if (!shippingAddress.trim()) {
      Alert.alert('Shipping address is required');
      return;
    }

    if (cartItems.length === 0) {
      Alert.alert('Your cart is empty');
      return;
    }

    submissionInProgress.current = true;
    setLoading(true);
    try {
      const parts: OrderPartPayload[] = cartItems.map((item) => ({
        item: item.part._id,
        quantity: item.quantity,
        price: item.part.sellingPrice,
        name: item.part.itemName,
        sku: item.part.sku,
      }));

      await orderService.createOrder({
        parts,
        shippingAddress: shippingAddress.trim(),
        shippingAddressDetails: shippingAddressDetails ?? {
          formattedAddress: shippingAddress.trim(),
          line1: shippingAddress.trim(),
        },
        paymentMethod,
        notes: notes.trim() || undefined,
        totalAmount: orderTotal,
      });

      Alert.alert('Order placed', 'Your parts order has been submitted successfully.');
      onOrderPlaced();
    } catch (error) {
      Alert.alert('Order failed', error instanceof Error ? error.message : 'Unable to place order');
    } finally {
      submissionInProgress.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Checkout</Text>
          <Pressable onPress={onBack} style={styles.backButton}>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        </View>
        <View style={styles.card}>
          <View style={styles.addressTitleRow}>
            <Text style={styles.label}>Shipping Address</Text>
            <Pressable style={styles.locationButton} onPress={() => setLocationPickerOpen(true)}>
              <MapPin size={15} color="#2563eb" />
              <Text style={styles.locationButtonText}>Choose location</Text>
            </Pressable>
          </View>
          {loadingAddresses ? (
            <View style={styles.addressLoading}>
              <ActivityIndicator size="small" color="#2563eb" />
              <Text style={styles.addressHint}>Loading saved addresses…</Text>
            </View>
          ) : savedAddresses.length ? (
            <View style={styles.savedAddressList}>
              {savedAddresses.map((address) => {
                const isSelected = selectedSavedAddressId === address.id;
                return (
                  <Pressable
                    key={address.id}
                    style={[styles.savedAddressOption, isSelected ? styles.savedAddressOptionActive : null]}
                    onPress={() => {
                      setShippingAddress(formatAddress(address));
                      setShippingAddressDetails(address);
                      setSelectedSavedAddressId(address.id);
                    }}
                  >
                    <Text style={[styles.savedAddressLabel, isSelected ? styles.savedAddressLabelActive : null]}>
                      {address.label || 'Saved address'}{address.isDefault ? ' · Default' : ''}
                    </Text>
                    <Text style={styles.savedAddressText} numberOfLines={2}>{formatAddress(address)}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : addressLoadError ? (
            <Text style={styles.addressError}>Saved addresses could not be loaded. You can still enter or choose a delivery address.</Text>
          ) : (
            <Text style={styles.addressHint}>No saved address yet. Choose a location or enter one below.</Text>
          )}
          <TextInput
            value={shippingAddress}
            onChangeText={(value) => {
              setShippingAddress(value);
              setShippingAddressDetails(null);
              setSelectedSavedAddressId(null);
            }}
            placeholder="Enter delivery or pickup address"
            placeholderTextColor="#94a3b8"
            style={styles.input}
            multiline
            maxLength={250}
          />
          {shippingAddress.trim() ? (
            <View style={styles.selectedAddressSummary}>
              <MapPin size={15} color="#2563eb" />
              <Text style={styles.selectedAddressText}>Order delivery: {shippingAddress.trim()}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Payment Method</Text>
          {(['cash', 'upi', 'card'] as const).map((method) => (
            <Pressable
              key={method}
              style={[styles.optionButton, paymentMethod === method ? styles.optionButtonActive : null]}
              onPress={() => setPaymentMethod(method)}
            >
              <Text style={[styles.optionText, paymentMethod === method ? styles.optionTextActive : null]}>{method.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Order Summary</Text>
          <Text style={styles.value}>{cartItems.length} part(s)</Text>
          <Text style={[styles.value, styles.total]}>Total: {formatCurrency(orderTotal)}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Add any order notes or instructions"
            placeholderTextColor="#94a3b8"
            style={styles.input}
            multiline
          />
        </View>
        <Pressable style={[styles.submitButton, loading && styles.submitButtonDisabled]} onPress={handlePlaceOrder} disabled={loading}>
          <Text style={styles.submitText}>{loading ? 'Placing Order...' : 'Place Order'}</Text>
        </Pressable>
      </ScrollView>
      <LocationPicker
        visible={locationPickerOpen}
        initialAddress={shippingAddressDetails ?? undefined}
        title="Delivery address"
        onClose={() => setLocationPickerOpen(false)}
        onConfirm={(address: LocationAddress) => {
          setShippingAddress(formatAddress(address));
          setShippingAddressDetails(address);
          setSelectedSavedAddressId(null);
          setLocationPickerOpen(false);
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 120 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  heading: { fontSize: 24, fontWeight: '900', color: '#0f172a' },
  backButton: { paddingHorizontal: 12, paddingVertical: 8 },
  backText: { color: '#2563eb', fontWeight: '700' },
  card: { backgroundColor: '#ffffff', borderRadius: 18, borderWidth: 1, borderColor: '#e2e8f0', padding: 16, marginBottom: 14 },
  label: { color: '#64748b', fontSize: 13, fontWeight: '700', marginBottom: 10 },
  addressTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  locationButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 9, backgroundColor: '#eff6ff' },
  locationButtonText: { color: '#2563eb', fontSize: 12, fontWeight: '800' },
  addressLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  addressHint: { color: '#64748b', fontSize: 12, marginBottom: 10 },
  addressError: { color: '#b91c1c', fontSize: 12, marginBottom: 10 },
  savedAddressList: { gap: 8, marginBottom: 12 },
  savedAddressOption: { padding: 11, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff' },
  savedAddressOptionActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  savedAddressLabel: { color: '#334155', fontSize: 12, fontWeight: '800', marginBottom: 3 },
  savedAddressLabelActive: { color: '#1d4ed8' },
  savedAddressText: { color: '#64748b', fontSize: 12, lineHeight: 17 },
  selectedAddressSummary: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 10 },
  selectedAddressText: { flex: 1, color: '#334155', fontSize: 12, lineHeight: 18 },
  input: { backgroundColor: '#f8fafc', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0', padding: 14, color: '#0f172a', minHeight: 52 },
  optionButton: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 10, backgroundColor: '#ffffff' },
  optionButtonActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  optionText: { color: '#0f172a', fontWeight: '700' },
  optionTextActive: { color: '#2563eb' },
  value: { color: '#0f172a', fontWeight: '700', marginBottom: 8 },
  total: { marginTop: 6, fontSize: 18 },
  submitButton: { backgroundColor: '#2563eb', borderRadius: 18, paddingVertical: 16, alignItems: 'center', marginTop: 10 },
  submitButtonDisabled: { backgroundColor: '#93c5fd' },
  submitText: { color: '#ffffff', fontWeight: '800', fontSize: 16 },
});

export default CheckoutScreen;

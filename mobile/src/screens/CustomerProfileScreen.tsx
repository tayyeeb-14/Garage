import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BookOpen,
  Car,
  Check,
  ChevronRight,
  KeyRound,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react-native';
import { API_URL } from '../config/api';
import { authApi, fetchWithAuth, clearAuthState } from '../services/authService';
import LocationPicker, { LocationAddress } from '../components/LocationPicker';
import { SavedAddress } from '../services/customerAddressService';
import { formatCurrency } from '../utils/currency';

interface CustomerProfile {
  _id: string;
  fullName: string;
  email?: string;
  phone?: string;
  phoneNormalized?: string;
  phoneVerifiedAt?: string;
  status?: string;
  address?: string;
  addresses?: SavedAddress[];
  hasPassword?: boolean;
}

type AddressForm = {
  label: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  formattedAddress: string;
  houseNumber: string;
  street: string;
  landmark: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
};

const emptyAddressForm: AddressForm = {
  label: 'Home',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  formattedAddress: '',
  houseNumber: '',
  street: '',
  landmark: '',
  isDefault: false,
};

interface VehicleItem {
  _id: string;
  plateNumber: string;
  make: string;
  modelName: string;
  year: number;
  color?: string;
  vin?: string;
}

interface BookingItem {
  _id: string;
  bookingId: string;
  status: string;
  bookingDate: string;
  preferredTime: string;
  address: string;
  vehicle?: { plateNumber?: string; make?: string; modelName?: string };
  services?: Array<{ name?: string; price?: number }>;
}

interface OrderItem {
  _id: string;
  orderId: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  totalAmount: number;
  shippingAddress?: string;
  createdAt?: string;
}

type ProfileTab = 'overview' | 'vehicles' | 'bookings' | 'addresses' | 'orders' | 'security';

interface CustomerProfileScreenProps {
  showMyBookings?: boolean;
  showMyOrders?: boolean;
  onShowMyBookings?: (show: boolean) => void;
  onShowMyOrders?: (show: boolean) => void;
  onOpenMyOrders?: () => void;
  onOpenCart?: () => void;
  onBookService?: () => void;
  onLogout?: () => Promise<void> | void;
}

const parsePayload = async (response: Response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const initials = (name?: string) => {
  const parts = (name || 'Customer').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'C';
};

const statusLabel = (status?: string) => {
  const value = (status || 'pending').replace(/_/g, ' ');
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const CustomerProfileScreen = ({
  showMyBookings,
  showMyOrders,
  onShowMyBookings,
  onShowMyOrders,
  onOpenMyOrders,
  onOpenCart,
  onBookService,
  onLogout,
}: CustomerProfileScreenProps) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleItem | null>(null);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [vehicleForm, setVehicleForm] = useState({ plateNumber: '', make: '', modelName: '', year: '', color: '', vin: '' });
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddressForm);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const loadProfile = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const [profileResponse, vehicleResponse, bookingResponse, orderResponse] = await Promise.all([
        fetchWithAuth(`${API_URL}/auth/profile`),
        fetchWithAuth(`${API_URL}/vehicles/me`),
        fetchWithAuth(`${API_URL}/bookings/customer/me`),
        fetchWithAuth(`${API_URL}/orders/customer/me`),
      ]);

      const [profilePayload, vehiclePayload, bookingPayload, orderPayload] = await Promise.all([
        parsePayload(profileResponse),
        parsePayload(vehicleResponse),
        parsePayload(bookingResponse),
        parsePayload(orderResponse),
      ]);

      if (!profileResponse.ok) throw new Error(profilePayload.message || 'Unable to load profile');

      setProfile(profilePayload.data ?? null);
      setVehicles(vehiclePayload.data ?? []);
      setBookings(bookingPayload.data ?? []);
      setOrders(orderPayload.data ?? []);

      const loadedProfile = profilePayload.data as CustomerProfile | null;
      setProfileName(loadedProfile?.fullName ?? '');
      setProfileEmail(loadedProfile?.email ?? '');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load profile');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (showMyBookings) setActiveTab('bookings');
  }, [showMyBookings]);

  useEffect(() => {
    if (showMyOrders) setActiveTab('orders');
  }, [showMyOrders]);

  const upcomingBookings = useMemo(() => bookings.filter((booking) => ['pending', 'confirmed', 'in_progress', 'ready_for_pickup'].includes(booking.status)), [bookings]);
  const completedBookings = useMemo(() => bookings.filter((booking) => booking.status === 'completed'), [bookings]);
  const cancelledBookings = useMemo(() => bookings.filter((booking) => booking.status === 'cancelled'), [bookings]);

  const saveProfile = async () => {
    if (profileName.trim().length < 2) {
      Alert.alert('Validation', 'Full name must be at least 2 characters');
      return;
    }
    setActionLoading(true);
    try {
      const response = await fetchWithAuth(`${API_URL}/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: profileName.trim(),
          email: profileEmail.trim() || '',
        }),
      });
      const payload = await parsePayload(response);
      if (!response.ok) throw new Error(payload.message || 'Unable to update profile');
      setEditProfileOpen(false);
      await loadProfile(true);
    } catch (saveError) {
      Alert.alert('Profile update failed', saveError instanceof Error ? saveError.message : 'Unable to update profile');
    } finally {
      setActionLoading(false);
    }
  };

  const openVehicleModal = (vehicle?: VehicleItem) => {
    setEditingVehicle(vehicle ?? null);
    setVehicleForm(vehicle ? {
      plateNumber: vehicle.plateNumber,
      make: vehicle.make,
      modelName: vehicle.modelName,
      year: String(vehicle.year),
      color: vehicle.color ?? '',
      vin: vehicle.vin ?? '',
    } : { plateNumber: '', make: '', modelName: '', year: '', color: '', vin: '' });
    setVehicleModalOpen(true);
  };

  const saveVehicle = async () => {
    if (!vehicleForm.plateNumber.trim() || !vehicleForm.make.trim() || !vehicleForm.modelName.trim() || !vehicleForm.year.trim()) {
      Alert.alert('Validation', 'Plate number, make, model, and year are required');
      return;
    }
    const year = Number(vehicleForm.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      Alert.alert('Validation', 'Enter a valid vehicle year');
      return;
    }

    setActionLoading(true);
    try {
      const method = editingVehicle ? 'PUT' : 'POST';
      const url = editingVehicle ? `${API_URL}/vehicles/${editingVehicle._id}` : `${API_URL}/vehicles`;
      const response = await fetchWithAuth(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plateNumber: vehicleForm.plateNumber.trim(),
          make: vehicleForm.make.trim(),
          modelName: vehicleForm.modelName.trim(),
          year,
          color: vehicleForm.color.trim() || undefined,
          vin: vehicleForm.vin.trim() || undefined,
        }),
      });
      const payload = await parsePayload(response);
      if (!response.ok) throw new Error(payload.message || 'Unable to save vehicle');
      setVehicleModalOpen(false);
      await loadProfile(true);
    } catch (saveError) {
      Alert.alert('Vehicle update failed', saveError instanceof Error ? saveError.message : 'Unable to save vehicle');
    } finally {
      setActionLoading(false);
    }
  };

  const deleteVehicle = (vehicle: VehicleItem) => {
    const confirmed = (globalThis as typeof globalThis & { confirm?: (message?: string) => boolean }).confirm;
    const remove = async () => {
      try {
        const response = await fetchWithAuth(`${API_URL}/vehicles/${vehicle._id}`, { method: 'DELETE' });
        const payload = await parsePayload(response);
        if (!response.ok) throw new Error(payload.message || 'Unable to delete vehicle');
        await loadProfile(true);
      } catch (deleteError) {
        Alert.alert('Delete failed', deleteError instanceof Error ? deleteError.message : 'Unable to delete vehicle');
      }
    };

    if (Platform.OS === 'web' && confirmed) {
      if (confirmed(`Delete ${vehicle.plateNumber}?`)) void remove();
      return;
    }

    Alert.alert('Delete vehicle', `Remove ${vehicle.plateNumber}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ]);
  };

  const openAddressModal = (address?: SavedAddress) => {
    setEditingAddress(address ?? null);
    setAddressForm(address ? {
      label: address.label === 'Work' || address.label === 'Office' ? 'Work' : address.label === 'Home' ? 'Home' : 'Other',
      line1: address.line1,
      line2: address.line2 ?? '',
      city: address.city ?? '',
      state: address.state ?? '',
      postalCode: address.postalCode ?? '',
      country: address.country ?? '',
      formattedAddress: address.formattedAddress ?? '',
      houseNumber: address.houseNumber ?? '',
      street: address.street ?? '',
      landmark: address.landmark ?? '',
      latitude: address.latitude,
      longitude: address.longitude,
      isDefault: Boolean(address.isDefault),
    } : { ...emptyAddressForm, isDefault: !(profile?.addresses?.length) });
    setAddressModalOpen(true);
  };

  const updateAddressField = (field: keyof AddressForm, value: string) => {
    setAddressForm((current) => ({
      ...current,
      [field]: value,
      formattedAddress: '',
      latitude: undefined,
      longitude: undefined,
    }));
  };

  const saveAddress = async () => {
    if (addressForm.line1.trim().length < 3) {
      Alert.alert('Validation', 'Enter a complete address');
      return;
    }

    const existing = profile?.addresses ?? [];
    const currentAddress: SavedAddress = {
      id: editingAddress?.id ?? `address-${Date.now()}`,
      label: addressForm.label,
      line1: addressForm.line1.trim(),
      ...(addressForm.line2.trim() ? { line2: addressForm.line2.trim() } : {}),
      ...(addressForm.city.trim() ? { city: addressForm.city.trim() } : {}),
      ...(addressForm.state.trim() ? { state: addressForm.state.trim() } : {}),
      ...(addressForm.postalCode.trim() ? { postalCode: addressForm.postalCode.trim() } : {}),
      ...(addressForm.country.trim() ? { country: addressForm.country.trim() } : {}),
      ...(addressForm.formattedAddress.trim().length >= 3 ? { formattedAddress: addressForm.formattedAddress.trim() } : {}),
      ...(addressForm.houseNumber.trim() ? { houseNumber: addressForm.houseNumber.trim() } : {}),
      ...(addressForm.street.trim() ? { street: addressForm.street.trim() } : {}),
      ...(addressForm.landmark.trim() ? { landmark: addressForm.landmark.trim() } : {}),
      ...(typeof addressForm.latitude === 'number' && typeof addressForm.longitude === 'number'
        ? { latitude: addressForm.latitude, longitude: addressForm.longitude }
        : {}),
      isDefault: addressForm.isDefault,
    };
    let addresses = editingAddress
      ? existing.map((address) => address.id === editingAddress.id
        ? { ...address, ...currentAddress, id: address.id }
        : address)
      : [...existing, currentAddress];
    const defaultId = addressForm.isDefault
      ? currentAddress.id
      : addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id;
    addresses = addresses.map((address) => ({ ...address, isDefault: address.id === defaultId }));

    setActionLoading(true);
    try {
      const response = await fetchWithAuth(`${API_URL}/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addresses }),
      });
      const payload = await parsePayload(response);
      if (!response.ok) throw new Error(payload.message || 'Unable to save address');
      setAddressModalOpen(false);
      await loadProfile(true);
    } catch (saveError) {
      Alert.alert('Address update failed', saveError instanceof Error ? saveError.message : 'Unable to save address');
    } finally {
      setActionLoading(false);
    }
  };

  const deleteAddress = (address: SavedAddress) => {
    const remove = async () => {
      const addresses = (profile?.addresses ?? []).filter((item) => item.id !== address.id);
      if (!addresses.some((item) => item.isDefault) && addresses.length) {
        addresses[0] = { ...addresses[0], isDefault: true };
      }
      try {
        const response = await fetchWithAuth(`${API_URL}/auth/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ addresses }),
        });
        const payload = await parsePayload(response);
        if (!response.ok) throw new Error(payload.message || 'Unable to delete address');
        await loadProfile(true);
      } catch (deleteError) {
        Alert.alert('Delete failed', deleteError instanceof Error ? deleteError.message : 'Unable to delete address');
      }
    };

    const confirmed = (globalThis as typeof globalThis & { confirm?: (message?: string) => boolean }).confirm;
    if (Platform.OS === 'web' && confirmed) {
      if (confirmed(`Delete the ${address.label || 'saved'} address?`)) void remove();
      return;
    }

    Alert.alert('Delete address', `Remove the ${address.label || 'saved'} address?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ]);
  };

  const savePassword = async () => {
    if (passwordForm.newPassword.length < 8) {
      Alert.alert('Validation', 'New password must be at least 8 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      Alert.alert('Validation', 'Passwords do not match');
      return;
    }

    setActionLoading(true);
    try {
      if (profileFormHasPassword) {
        await authApi.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      } else {
        await authApi.setPassword(passwordForm.newPassword, passwordForm.currentPassword || undefined);
      }
      setPasswordModalOpen(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      Alert.alert('Password updated', 'Your password has been updated successfully');
    } catch (passwordError) {
      Alert.alert('Password update failed', passwordError instanceof Error ? passwordError.message : 'Unable to update password');
    } finally {
      setActionLoading(false);
    }
  };

  const profileFormHasPassword = Boolean(profile?.hasPassword);

  const logout = async () => {
    await clearAuthState();
    await onLogout?.();
  };

  const tabs: Array<{ key: ProfileTab; label: string; icon: typeof UserRound }> = [
    { key: 'overview', label: 'Overview', icon: UserRound },
    { key: 'vehicles', label: 'Vehicles', icon: Car },
    { key: 'bookings', label: 'Bookings', icon: BookOpen },
    { key: 'addresses', label: 'Addresses', icon: MapPin },
    { key: 'orders', label: 'Orders', icon: Package },
    { key: 'security', label: 'Security', icon: ShieldCheck },
  ];

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Loading profile…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorScreen}>
        <Text style={styles.errorTitle}>Profile unavailable</Text>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable style={styles.primaryButton} onPress={() => void loadProfile()}><Text style={styles.primaryButtonText}>Retry</Text></Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadProfile(true)} tintColor="#2563eb" />}
      >
        <View style={styles.headerCard}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initials(profile?.fullName)}</Text></View>
          <View style={styles.headerCopy}>
            <Text style={styles.name}>{profile?.fullName || 'M Enterprises Customer'}</Text>
            <Text style={styles.mobile}>{profile?.phoneNormalized ? `+91 ${profile.phoneNormalized}` : profile?.phone || 'Mobile not available'}</Text>
            <View style={styles.statusRow}>
              <View style={[styles.statusChip, profile?.status === 'blocked' && styles.statusBlocked]}>
                <Text style={styles.statusText}>{profile?.phoneVerifiedAt ? 'Phone verified' : statusLabel(profile?.status)}</Text>
              </View>
              {profile?.status ? <Text style={styles.statusSecondary}>{statusLabel(profile.status)}</Text> : null}
            </View>
          </View>
          <Pressable style={styles.editButton} onPress={() => setEditProfileOpen(true)}>
            <Pencil size={16} color="#2563eb" />
            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <Pressable key={tab.key} style={[styles.tabChip, active && styles.tabChipActive]} onPress={() => setActiveTab(tab.key)}>
                <Icon size={15} color={active ? '#ffffff' : '#64748b'} />
                <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeTab === 'overview' ? (
          <>
            <SectionTitle title="Personal information" />
            <View style={styles.infoCard}>
              <InfoRow label="Full name" value={profile?.fullName || 'Not provided'} />
              <InfoRow label="Mobile number" value={profile?.phoneNormalized ? `+91 ${profile.phoneNormalized}` : profile?.phone || 'Not provided'} />
              <InfoRow label="Email" value={profile?.email || 'Not provided'} />
            </View>

            <View style={styles.quickGrid}>
              <QuickMetric icon={Car} label="Vehicles" value={vehicles.length} onPress={() => setActiveTab('vehicles')} />
              <QuickMetric icon={BookOpen} label="Bookings" value={bookings.length} onPress={() => setActiveTab('bookings')} />
              <QuickMetric icon={Package} label="Orders" value={orders.length} onPress={() => setActiveTab('orders')} />
            </View>

            <SectionTitle title="Help & support" />
            <View style={styles.infoCard}>
              <InfoAction icon={LifeBuoy} label="Customer support" value="Get help with an active booking or order" />
              <InfoAction icon={ShieldCheck} label="FAQ" value="Booking, payments, vehicles, and account help" />
            </View>
          </>
        ) : null}

        {activeTab === 'vehicles' ? (
          <>
            <SectionTitle title="My vehicles" action="Add vehicle" onAction={() => openVehicleModal()} />
            {vehicles.length ? vehicles.map((vehicle) => (
              <View key={vehicle._id} style={styles.listCard}>
                <View style={styles.listIcon}><Car size={20} color="#2563eb" /></View>
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{vehicle.make} {vehicle.modelName}</Text>
                  <Text style={styles.listMeta}>{vehicle.plateNumber} · {vehicle.year}</Text>
                  {vehicle.color ? <Text style={styles.listMeta}>{vehicle.color}</Text> : null}
                </View>
                <Pressable style={styles.iconAction} onPress={() => openVehicleModal(vehicle)}><Pencil size={16} color="#64748b" /></Pressable>
                <Pressable style={styles.iconAction} onPress={() => deleteVehicle(vehicle)}><Trash2 size={16} color="#dc2626" /></Pressable>
              </View>
            )) : <EmptyCard title="No vehicles yet" text="Add a vehicle to personalise bookings and compatibility." />}
          </>
        ) : null}

        {activeTab === 'bookings' ? (
          <>
            <SectionTitle title="Upcoming" />
            {upcomingBookings.length ? upcomingBookings.map((booking) => <BookingCard key={booking._id} booking={booking} />) : <EmptyCard title="No upcoming bookings" text="You do not have an active appointment." />}
            <SectionTitle title="Completed" />
            {completedBookings.length ? completedBookings.map((booking) => <BookingCard key={booking._id} booking={booking} />) : <EmptyCard title="No completed bookings" text="Completed service history will appear here." />}
            <SectionTitle title="Cancelled" />
            {cancelledBookings.length ? cancelledBookings.map((booking) => <BookingCard key={booking._id} booking={booking} />) : <EmptyCard title="No cancelled bookings" text="Cancelled bookings will appear here." />}
          </>
        ) : null}

        {activeTab === 'addresses' ? (
          <>
            <SectionTitle title="Saved addresses" action="Add address" onAction={() => openAddressModal()} />
            {(profile?.addresses ?? []).length ? (profile?.addresses ?? []).map((address) => (
              <View key={address.id} style={styles.listCard}>
                <View style={styles.listIcon}><MapPin size={20} color="#2563eb" /></View>
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{address.label || 'Saved address'}{address.isDefault ? ' · Default' : ''}</Text>
                  <Text style={styles.listMeta}>{address.line1}{address.line2 ? `, ${address.line2}` : ''}</Text>
                  <Text style={styles.listMeta}>{[address.city, address.state, address.postalCode].filter(Boolean).join(', ')}</Text>
                </View>
                <Pressable style={styles.iconAction} onPress={() => openAddressModal(address)}><Pencil size={16} color="#64748b" /></Pressable>
                <Pressable style={styles.iconAction} onPress={() => void deleteAddress(address)}><Trash2 size={16} color="#dc2626" /></Pressable>
              </View>
            )) : <EmptyCard title="No saved addresses" text="Add an address for faster bookings and orders." />}
          </>
        ) : null}

        {activeTab === 'orders' ? (
          <>
            <SectionTitle title="Orders & payments" />
            {orders.length ? orders.map((order) => (
              <View key={order._id} style={styles.listCard}>
                <View style={styles.listIcon}><Wallet size={20} color="#2563eb" /></View>
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{order.orderId}</Text>
                  <Text style={styles.listMeta}>{formatCurrency(order.totalAmount)} · {statusLabel(order.paymentStatus)}</Text>
                  <Text style={styles.listMeta}>{statusLabel(order.orderStatus)}</Text>
                </View>
              </View>
            )) : <EmptyCard title="No orders yet" text="Parts and service orders will appear here." />}
          </>
        ) : null}

        {activeTab === 'security' ? (
          <>
            <SectionTitle title="Password & security" />
            <View style={styles.infoCard}>
              <InfoAction icon={KeyRound} label="Set or change password" value="Secure access for password login" onPress={() => setPasswordModalOpen(true)} />
              <InfoAction icon={KeyRound} label="Forgot password" value="Use mobile OTP to reset your password" onPress={() => void logout()} />
              <InfoAction icon={LogOut} label="Logout" value="Sign out of this device" danger onPress={() => void logout()} />
            </View>
          </>
        ) : null}
      </ScrollView>

      <ProfileModal open={editProfileOpen} title="Edit profile" onClose={() => setEditProfileOpen(false)}>
        <Text style={styles.modalLabel}>Full name</Text>
        <TextInput value={profileName} onChangeText={setProfileName} style={styles.modalInput} placeholder="Full name" />
        <Text style={styles.modalLabel}>Email</Text>
        <TextInput value={profileEmail} onChangeText={setProfileEmail} style={styles.modalInput} placeholder="Email" keyboardType="email-address" autoCapitalize="none" />
        <Pressable style={styles.primaryButton} onPress={() => void saveProfile()} disabled={actionLoading}><Text style={styles.primaryButtonText}>{actionLoading ? 'Saving…' : 'Save changes'}</Text></Pressable>
      </ProfileModal>

      <ProfileModal open={vehicleModalOpen} title={editingVehicle ? 'Edit vehicle' : 'Add vehicle'} onClose={() => setVehicleModalOpen(false)}>
        <Text style={styles.modalLabel}>Plate number</Text>
        <TextInput value={vehicleForm.plateNumber} onChangeText={(value) => setVehicleForm((current) => ({ ...current, plateNumber: value }))} style={styles.modalInput} placeholder="Plate number" />
        <Text style={styles.modalLabel}>Make</Text>
        <TextInput value={vehicleForm.make} onChangeText={(value) => setVehicleForm((current) => ({ ...current, make: value }))} style={styles.modalInput} placeholder="Make" />
        <Text style={styles.modalLabel}>Model</Text>
        <TextInput value={vehicleForm.modelName} onChangeText={(value) => setVehicleForm((current) => ({ ...current, modelName: value }))} style={styles.modalInput} placeholder="Model" />
        <Text style={styles.modalLabel}>Year</Text>
        <TextInput value={vehicleForm.year} onChangeText={(value) => setVehicleForm((current) => ({ ...current, year: value }))} style={styles.modalInput} placeholder="Year" keyboardType="number-pad" />
        <Text style={styles.modalLabel}>Color</Text>
        <TextInput value={vehicleForm.color} onChangeText={(value) => setVehicleForm((current) => ({ ...current, color: value }))} style={styles.modalInput} placeholder="Color" />
        <Text style={styles.modalLabel}>VIN</Text>
        <TextInput value={vehicleForm.vin} onChangeText={(value) => setVehicleForm((current) => ({ ...current, vin: value }))} style={styles.modalInput} placeholder="VIN" />
        <Pressable style={styles.primaryButton} onPress={() => void saveVehicle()} disabled={actionLoading}><Text style={styles.primaryButtonText}>{actionLoading ? 'Saving…' : 'Save vehicle'}</Text></Pressable>
      </ProfileModal>

      <ProfileModal open={addressModalOpen} title={editingAddress ? 'Edit address' : 'Add address'} onClose={() => setAddressModalOpen(false)}>
        <Text style={styles.modalLabel}>Label</Text>
        <View style={styles.addressLabelRow}>
          {(['Home', 'Work', 'Other'] as const).map((label) => {
            const active = addressForm.label === label;
            return (
              <Pressable
                key={label}
                style={[styles.addressLabelChip, active && styles.addressLabelChipActive]}
                onPress={() => setAddressForm((current) => ({ ...current, label }))}
              >
                {active ? <Check size={14} color="#2563eb" /> : null}
                <Text style={[styles.addressLabelText, active && styles.addressLabelTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          style={styles.locationPickerButton}
          onPress={() => {
            setAddressModalOpen(false);
            setLocationPickerOpen(true);
          }}
        >
          <MapPin size={16} color="#2563eb" />
          <Text style={styles.locationPickerButtonText}>Use current location or search</Text>
        </Pressable>
        <Text style={styles.modalLabel}>Address line 1</Text>
        <TextInput value={addressForm.line1} onChangeText={(value) => updateAddressField('line1', value)} style={styles.modalInput} placeholder="Address" maxLength={250} />
        <Text style={styles.modalLabel}>Address line 2</Text>
        <TextInput value={addressForm.line2} onChangeText={(value) => updateAddressField('line2', value)} style={styles.modalInput} placeholder="Apartment / Area" />
        <Text style={styles.modalLabel}>City</Text>
        <TextInput value={addressForm.city} onChangeText={(value) => updateAddressField('city', value)} style={styles.modalInput} placeholder="City" />
        <Text style={styles.modalLabel}>State</Text>
        <TextInput value={addressForm.state} onChangeText={(value) => updateAddressField('state', value)} style={styles.modalInput} placeholder="State" />
        <Text style={styles.modalLabel}>Postal code</Text>
        <TextInput value={addressForm.postalCode} onChangeText={(value) => updateAddressField('postalCode', value)} style={styles.modalInput} placeholder="Postal code" />
        <Pressable
          style={styles.defaultAddressToggle}
          onPress={() => setAddressForm((current) => ({ ...current, isDefault: !current.isDefault }))}
        >
          <View style={[styles.defaultAddressCheckbox, addressForm.isDefault && styles.defaultAddressCheckboxActive]}>
            {addressForm.isDefault ? <Check size={13} color="#ffffff" /> : null}
          </View>
          <Text style={styles.defaultAddressText}>Set as my default address</Text>
        </Pressable>
        <Pressable style={styles.primaryButton} onPress={() => void saveAddress()} disabled={actionLoading}><Text style={styles.primaryButtonText}>{actionLoading ? 'Saving…' : 'Save address'}</Text></Pressable>
      </ProfileModal>

      <ProfileModal open={passwordModalOpen} title="Password & security" onClose={() => setPasswordModalOpen(false)}>
        <Text style={styles.modalLabel}>Current password</Text>
        <TextInput value={passwordForm.currentPassword} onChangeText={(value) => setPasswordForm((current) => ({ ...current, currentPassword: value }))} style={styles.modalInput} secureTextEntry placeholder="Current password" />
        <Text style={styles.modalLabel}>New password</Text>
        <TextInput value={passwordForm.newPassword} onChangeText={(value) => setPasswordForm((current) => ({ ...current, newPassword: value }))} style={styles.modalInput} secureTextEntry placeholder="At least 8 characters" />
        <Text style={styles.modalLabel}>Confirm password</Text>
        <TextInput value={passwordForm.confirmPassword} onChangeText={(value) => setPasswordForm((current) => ({ ...current, confirmPassword: value }))} style={styles.modalInput} secureTextEntry placeholder="Confirm password" />
        <Pressable style={styles.primaryButton} onPress={() => void savePassword()} disabled={actionLoading}><Text style={styles.primaryButtonText}>{actionLoading ? 'Saving…' : 'Update password'}</Text></Pressable>
      </ProfileModal>
      <LocationPicker
        visible={locationPickerOpen}
        initialAddress={addressForm}
        onClose={() => {
          setLocationPickerOpen(false);
          setAddressModalOpen(true);
        }}
        onConfirm={(pickedAddress: LocationAddress) => {
          setAddressForm((current) => ({
            ...current,
            ...pickedAddress,
            label: pickedAddress.label || current.label,
            isDefault: current.isDefault,
          }));
          setLocationPickerOpen(false);
          setAddressModalOpen(true);
        }}
      />
    </View>
  );
};

const SectionTitle = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => (
  <View style={styles.sectionTitleRow}>
    <Text style={styles.sectionTitleText}>{title}</Text>
    {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
  </View>
);

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>
);

const InfoAction = ({ icon: Icon, label, value, onPress, danger }: { icon: typeof ShieldCheck; label: string; value: string; onPress?: () => void; danger?: boolean }) => (
  <Pressable style={styles.infoAction} onPress={onPress} disabled={!onPress}>
    <View style={[styles.infoActionIcon, danger && styles.infoActionIconDanger]}><Icon size={18} color={danger ? '#dc2626' : '#2563eb'} /></View>
    <View style={styles.infoActionCopy}><Text style={[styles.infoActionLabel, danger && styles.infoActionLabelDanger]}>{label}</Text><Text style={styles.infoActionValue}>{value}</Text></View>
    {onPress ? <ChevronRight size={17} color="#94a3b8" /> : null}
  </Pressable>
);

const QuickMetric = ({ icon: Icon, label, value, onPress }: { icon: typeof Car; label: string; value: number; onPress: () => void }) => (
  <Pressable style={styles.metricCard} onPress={onPress}>
    <Icon size={18} color="#2563eb" />
    <Text style={styles.metricValue}>{value}</Text>
    <Text style={styles.metricLabel}>{label}</Text>
  </Pressable>
);

const EmptyCard = ({ title, text }: { title: string; text: string }) => (
  <View style={styles.emptyCard}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>
);

const BookingCard = ({ booking }: { booking: BookingItem }) => (
  <View style={styles.listCard}>
    <View style={styles.listIcon}><BookOpen size={20} color="#2563eb" /></View>
    <View style={styles.listCopy}>
      <Text style={styles.listTitle}>{booking.bookingId}</Text>
      <Text style={styles.listMeta}>{new Date(booking.bookingDate).toLocaleDateString()} · {booking.preferredTime}</Text>
      <Text style={styles.listMeta}>{booking.vehicle ? `${booking.vehicle.make || ''} ${booking.vehicle.modelName || ''}`.trim() : 'Vehicle not specified'}</Text>
    </View>
    <View style={styles.statusChip}><Text style={styles.statusText}>{statusLabel(booking.status)}</Text></View>
  </View>
);

const ProfileModal = ({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) => (
  <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.modalBackdrop}>
      <View style={styles.modalCard}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Pressable style={styles.modalClose} onPress={onClose}><X size={18} color="#475569" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 140 },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' },
  loadingText: { color: '#64748b', marginTop: 10 },
  errorScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#f8fafc' },
  errorTitle: { color: '#0f172a', fontSize: 18, fontWeight: '800' },
  errorText: { color: '#64748b', textAlign: 'center', marginTop: 8, marginBottom: 16 },
  headerCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, padding: 14, marginBottom: 14 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#2563eb', fontSize: 20, fontWeight: '800' },
  headerCopy: { flex: 1, minWidth: 0, marginHorizontal: 12 },
  name: { color: '#0f172a', fontSize: 17, fontWeight: '800' },
  mobile: { color: '#64748b', fontSize: 12, marginTop: 3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  statusChip: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 4 },
  statusBlocked: { backgroundColor: '#fef2f2' },
  statusText: { color: '#047857', fontSize: 10, fontWeight: '800' },
  statusSecondary: { color: '#94a3b8', fontSize: 10, textTransform: 'capitalize' },
  editButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#dbeafe', borderRadius: 8, paddingHorizontal: 9 },
  editButtonText: { color: '#2563eb', fontSize: 12, fontWeight: '700' },
  tabRow: { gap: 8, paddingBottom: 14 },
  tabChip: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff' },
  tabChipActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  tabChipText: { color: '#64748b', fontSize: 12, fontWeight: '700' },
  tabChipTextActive: { color: '#ffffff' },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 8 },
  sectionTitleText: { color: '#0f172a', fontSize: 15, fontWeight: '800' },
  sectionAction: { color: '#2563eb', fontSize: 12, fontWeight: '700' },
  infoCard: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, marginBottom: 14, overflow: 'hidden' },
  infoRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  infoLabel: { color: '#64748b', fontSize: 12 },
  infoValue: { flex: 1, color: '#0f172a', fontSize: 13, fontWeight: '700', textAlign: 'right' },
  quickGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  metricCard: { flex: 1, minHeight: 92, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  metricValue: { color: '#0f172a', fontSize: 18, fontWeight: '800', marginTop: 5 },
  metricLabel: { color: '#64748b', fontSize: 11, marginTop: 2 },
  infoAction: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  infoActionIcon: { width: 38, height: 38, borderRadius: 9, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  infoActionIconDanger: { backgroundColor: '#fef2f2' },
  infoActionCopy: { flex: 1 },
  infoActionLabel: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
  infoActionLabelDanger: { color: '#dc2626' },
  infoActionValue: { color: '#64748b', fontSize: 11, marginTop: 3 },
  listCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 10, marginBottom: 8 },
  listIcon: { width: 40, height: 40, borderRadius: 9, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  listCopy: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  listTitle: { color: '#0f172a', fontSize: 13, fontWeight: '800' },
  listMeta: { color: '#64748b', fontSize: 11, marginTop: 3 },
  iconAction: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { minHeight: 120, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 18, marginBottom: 10 },
  emptyTitle: { color: '#0f172a', fontSize: 14, fontWeight: '800' },
  emptyText: { color: '#64748b', fontSize: 12, textAlign: 'center', marginTop: 6 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  modalCard: { maxHeight: '88%', backgroundColor: '#ffffff', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: 20 },
  modalHeader: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { color: '#0f172a', fontSize: 16, fontWeight: '800' },
  modalClose: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  modalContent: { padding: 16, paddingBottom: 24 },
  modalLabel: { color: '#475569', fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  modalInput: { height: 48, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9, paddingHorizontal: 12, color: '#0f172a', backgroundColor: '#ffffff' },
  addressLabelRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  addressLabelChip: { minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addressLabelChipActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  addressLabelText: { color: '#475569', fontSize: 13, fontWeight: '700' },
  addressLabelTextActive: { color: '#1d4ed8' },
  locationPickerButton: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: '#eff6ff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6 },
  locationPickerButtonText: { color: '#1d4ed8', fontWeight: '800', fontSize: 13 },
  defaultAddressToggle: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 14 },
  defaultAddressCheckbox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: '#94a3b8', alignItems: 'center', justifyContent: 'center' },
  defaultAddressCheckboxActive: { borderColor: '#2563eb', backgroundColor: '#2563eb' },
  defaultAddressText: { color: '#334155', fontSize: 13, fontWeight: '700' },
  primaryButton: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#2563eb', marginTop: 16 },
  primaryButtonText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});

export default CustomerProfileScreen;

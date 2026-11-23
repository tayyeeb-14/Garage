import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Car, Check, ChevronDown, ChevronRight, Package, Plus, Search, ShoppingCart, SlidersHorizontal, X } from 'lucide-react-native';
import { PublicPart, Vehicle, fetchVehicles } from '../services/dashboardService';
import { usePublicParts } from '../hooks/usePublicParts';
import { formatCurrency } from '../utils/currency';

const PARTS_PARAMS = { limit: 50, sort: 'name-asc' } as const;

interface PartsScreenProps {
  onAddToCart?: (part: PublicPart) => void;
  onOpenCart?: () => void;
  cartItemCount?: number;
  cartTotal?: number;
  cartQuantityByPart?: Record<string, number>;
}

type AvailabilityFilter = 'all' | 'in-stock' | 'low-stock' | 'on-sale';

const normalize = (value: string) => value.trim().toLowerCase();

const partIsCompatible = (part: PublicPart, vehicle: Vehicle | null) => {
  if (!vehicle || !part.compatibleVehicles?.length) return false;
  const vehicleName = normalize(`${vehicle.make} ${vehicle.modelName}`);
  return part.compatibleVehicles.some((compatibility) => {
    const value = normalize(compatibility);
    return Boolean(value) && (value === vehicleName || value.includes(vehicleName) || vehicleName.includes(value));
  });
};

const PartsScreen = ({
  onAddToCart,
  onOpenCart,
  cartItemCount = 0,
  cartTotal = 0,
  cartQuantityByPart = {},
}: PartsScreenProps) => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const { parts, loading, error, refresh } = usePublicParts(
    debouncedSearch ? { ...PARTS_PARAMS, search: debouncedSearch } : PARTS_PARAMS,
  );
  const [refreshing, setRefreshing] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [vehiclePickerOpen, setVehiclePickerOpen] = useState(false);
  const [filterPickerOpen, setFilterPickerOpen] = useState(false);
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPart, setSelectedPart] = useState<PublicPart | null>(null);
  const [addedPartId, setAddedPartId] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { width } = useWindowDimensions();
  const columnCount = width >= 1000 ? 4 : width >= 650 ? 3 : 2;

  useEffect(() => {
    let active = true;
    void fetchVehicles().then((result) => {
      if (!active) return;
      setVehicles(result);
      setSelectedVehicleId((current) => current || result[0]?._id || '');
      setVehiclesLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => {
    if (addedTimer.current) clearTimeout(addedTimer.current);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const selectedVehicle = vehicles.find((vehicle) => vehicle._id === selectedVehicleId) ?? vehicles[0] ?? null;
  const categories = useMemo(() => {
    const seen = new Set<string>();
    return parts
      .map((part) => part.category?.trim())
      .filter((category): category is string => Boolean(category))
      .filter((category) => {
        const key = normalize(category);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [parts]);

  const filteredParts = useMemo(() => {
    const query = normalize(search);
    const matching = parts.filter((part) => {
      const searchText = normalize([part.itemName, part.brand, part.category, part.sku, part.shortDescription, part.description].filter(Boolean).join(' '));
      const matchesSearch = !query || searchText.includes(query);
      const matchesCategory = selectedCategory === 'All' || normalize(part.category) === normalize(selectedCategory);
      const matchesAvailability = availabilityFilter === 'all'
        || (availabilityFilter === 'in-stock' && (part.status === 'In Stock' || part.status === 'Low Stock'))
        || (availabilityFilter === 'low-stock' && part.status === 'Low Stock')
        || (availabilityFilter === 'on-sale' && Boolean(part.originalPrice && part.originalPrice > part.sellingPrice));
      return matchesSearch && matchesCategory && matchesAvailability;
    });

    if (!selectedVehicle) return matching;
    return matching
      .map((part, index) => ({ part, index, compatible: partIsCompatible(part, selectedVehicle) }))
      .sort((left, right) => Number(right.compatible) - Number(left.compatible) || left.index - right.index)
      .map(({ part }) => part);
  }, [availabilityFilter, parts, search, selectedCategory, selectedVehicle]);

  const addPart = (part: PublicPart) => {
    if (!onAddToCart || part.status === 'Out Of Stock') return;
    onAddToCart(part);
    setAddedPartId(part._id);
    setToastMessage(`${part.itemName} added to cart`);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => {
      setAddedPartId('');
      setToastMessage('');
    }, 2200);
  };

  const listEmpty = useMemo(() => {
    if (loading) {
      return (
        <View style={styles.stateCard}>
          <ActivityIndicator color="#2563eb" />
          <Text style={styles.stateText}>Loading spare parts…</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.stateCard}>
          <Text style={styles.stateTitle}>{error}</Text>
          <Text style={styles.stateText}>Check your connection and try again.</Text>
          <Pressable style={styles.retryButton} onPress={() => void refresh()} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.stateCard}>
        <View style={styles.emptyIcon}><Package size={25} color="#2563eb" /></View>
        <Text style={styles.stateTitle}>{parts.length ? 'No matching parts' : 'No parts available'}</Text>
        <Text style={styles.stateText}>{parts.length ? 'Try another search or clear your filters.' : 'Spare parts will appear here when available.'}</Text>
        {parts.length ? (
          <Pressable onPress={() => { setSearch(''); setSelectedCategory('All'); setAvailabilityFilter('all'); }} style={styles.retryButton} accessibilityRole="button">
            <Text style={styles.retryText}>Clear filters</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }, [error, loading, parts.length, refresh]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>Spare Parts</Text>
          <Text style={styles.topBarSubtitle}>Find the right fit for your vehicle</Text>
        </View>
        <Pressable style={styles.headerCartButton} onPress={onOpenCart} accessibilityRole="button" accessibilityLabel={`Open cart, ${cartItemCount} items`}>
          <ShoppingCart size={21} color="#0f172a" />
          {cartItemCount > 0 ? <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartItemCount > 99 ? '99+' : cartItemCount}</Text></View> : null}
        </Pressable>
      </View>

      <FlatList
        key={`parts-grid-${columnCount}`}
        data={loading ? [] : filteredParts}
        numColumns={columnCount}
        columnWrapperStyle={styles.gridRow}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => (
          <PartCard
            part={item}
            vehicle={selectedVehicle}
            added={addedPartId === item._id}
            cartQuantity={cartQuantityByPart[item._id] ?? 0}
            onOpenDetails={() => setSelectedPart(item)}
            onAddToCart={() => addPart(item)}
          />
        )}
        ListHeaderComponent={(
          <View style={styles.listHeader}>
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Search size={18} color="#94a3b8" />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search parts, brands, SKU"
                  placeholderTextColor="#94a3b8"
                  style={styles.searchInput}
                  returnKeyType="search"
                  autoCapitalize="none"
                />
                {search ? <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Clear search"><X size={17} color="#64748b" /></Pressable> : null}
              </View>
              <Pressable
                style={[styles.filterButton, availabilityFilter !== 'all' && styles.filterButtonActive]}
                onPress={() => setFilterPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Filter spare parts"
              >
                <SlidersHorizontal size={19} color={availabilityFilter !== 'all' ? '#ffffff' : '#2563eb'} />
              </Pressable>
            </View>

            <View style={styles.vehicleCard}>
              <View style={styles.vehicleIcon}><Car size={19} color="#2563eb" /></View>
              <View style={styles.vehicleCopy}>
                <Text style={styles.vehicleLabel}>MY VEHICLE</Text>
                <Text style={styles.vehicleName} numberOfLines={1}>
                  {vehiclesLoading ? 'Loading your vehicle…' : selectedVehicle ? `${selectedVehicle.make} ${selectedVehicle.modelName}` : 'No vehicle selected'}
                </Text>
                {selectedVehicle?.plateNumber ? <Text style={styles.vehiclePlate}>{selectedVehicle.plateNumber}</Text> : null}
              </View>
              <Pressable style={styles.changeVehicleButton} onPress={() => setVehiclePickerOpen(true)} accessibilityRole="button">
                <Text style={styles.changeVehicleText}>{selectedVehicle ? 'Change' : 'Select'}</Text>
                <ChevronDown size={15} color="#2563eb" />
              </Pressable>
            </View>

            <View style={styles.categoryHeader}>
              <Text style={styles.sectionTitle}>Categories</Text>
              {availabilityFilter !== 'all' ? <Text style={styles.filterApplied}>Filter applied</Text> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRail}>
              {['All', ...categories].map((category) => {
                const active = normalize(selectedCategory) === normalize(category);
                return (
                  <Pressable
                    key={category}
                    onPress={() => setSelectedCategory(category)}
                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{category}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.resultsHeader}>
              <Text style={styles.sectionTitle}>Available parts</Text>
              <Text style={styles.resultsCount}>{loading ? '…' : filteredParts.length}</Text>
            </View>
            {error && parts.length > 0 ? (
              <View style={styles.inlineError}>
                <Text style={styles.inlineErrorText}>{error}</Text>
                <Pressable onPress={() => void refresh()} accessibilityRole="button"><Text style={styles.inlineRetryText}>Retry</Text></Pressable>
              </View>
            ) : null}
          </View>
        )}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={[styles.content, { paddingBottom: cartItemCount > 0 ? 205 : 130 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />}
      />

      {cartItemCount > 0 ? (
        <View style={styles.cartBar}>
          <View style={styles.cartBarSummary}>
            <Text style={styles.cartBarCount}>{cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}</Text>
            <Text style={styles.cartBarTotal}>{formatCurrency(cartTotal)}</Text>
          </View>
          <Pressable style={styles.viewCartButton} onPress={onOpenCart} accessibilityRole="button">
            <Text style={styles.viewCartText}>View Cart</Text>
            <ChevronRight size={17} color="#ffffff" />
          </Pressable>
        </View>
      ) : null}

      {toastMessage ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Check size={17} color="#047857" />
          <Text style={styles.toastText} numberOfLines={1}>{toastMessage}</Text>
        </View>
      ) : null}

      <Modal visible={filterPickerOpen} transparent animationType="fade" onRequestClose={() => setFilterPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter parts</Text>
              <Pressable onPress={() => setFilterPickerOpen(false)} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Close filters"><X size={20} color="#475569" /></Pressable>
            </View>
            {([
              ['all', 'All parts'],
              ['in-stock', 'Available'],
              ['low-stock', 'Low stock'],
              ['on-sale', 'On sale'],
            ] as Array<[AvailabilityFilter, string]>).map(([value, label]) => (
              <Pressable key={value} style={styles.optionRow} onPress={() => { setAvailabilityFilter(value); setFilterPickerOpen(false); }} accessibilityRole="button">
                <Text style={styles.optionText}>{label}</Text>
                {availabilityFilter === value ? <Check size={18} color="#2563eb" /> : null}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>

      <Modal visible={vehiclePickerOpen} transparent animationType="slide" onRequestClose={() => setVehiclePickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Choose a vehicle</Text>
              <Pressable onPress={() => setVehiclePickerOpen(false)} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Close vehicle selector"><X size={20} color="#475569" /></Pressable>
            </View>
            {vehiclesLoading ? (
              <View style={styles.noVehicleState}>
                <ActivityIndicator color="#2563eb" />
                <Text style={styles.optionMeta}>Loading saved vehicles…</Text>
              </View>
            ) : vehicles.length ? vehicles.map((vehicle) => {
              const active = vehicle._id === selectedVehicle?._id;
              return (
                <Pressable
                  key={vehicle._id}
                  style={styles.optionRow}
                  onPress={() => { setSelectedVehicleId(vehicle._id); setVehiclePickerOpen(false); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <View style={styles.vehicleOptionIcon}><Car size={18} color="#2563eb" /></View>
                  <View style={styles.vehicleOptionCopy}>
                    <Text style={styles.optionText}>{vehicle.make} {vehicle.modelName}</Text>
                    <Text style={styles.optionMeta}>{vehicle.plateNumber}</Text>
                  </View>
                  {active ? <Check size={18} color="#2563eb" /> : null}
                </Pressable>
              );
            }) : (
              <View style={styles.noVehicleState}>
                <Car size={24} color="#94a3b8" />
                <Text style={styles.optionMeta}>No saved vehicles are available.</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <PartDetailsModal
        part={selectedPart}
        cartQuantity={selectedPart ? cartQuantityByPart[selectedPart._id] ?? 0 : 0}
        onClose={() => setSelectedPart(null)}
        onAddToCart={() => {
          if (selectedPart) addPart(selectedPart);
          setSelectedPart(null);
        }}
      />
    </View>
  );
};

const PartCard = ({
  part,
  vehicle,
  added,
  cartQuantity,
  onOpenDetails,
  onAddToCart,
}: {
  part: PublicPart;
  vehicle: Vehicle | null;
  added: boolean;
  cartQuantity: number;
  onOpenDetails: () => void;
  onAddToCart: () => void;
}) => {
  const compatible = partIsCompatible(part, vehicle);
  const discount = part.discountPercent ?? (
    part.originalPrice && part.originalPrice > part.sellingPrice
      ? Math.round((1 - part.sellingPrice / part.originalPrice) * 100)
      : 0
  );

  return (
    <View style={styles.productCard}>
      <Pressable onPress={onOpenDetails} accessibilityRole="button" accessibilityLabel={`View details for ${part.itemName}`}>
        <ProductImage image={part.image} imageStyle={styles.productImage} placeholderStyle={styles.productImagePlaceholder} iconSize={31} />
        {discount > 0 ? <View style={styles.discountBadge}><Text style={styles.discountBadgeText}>{discount}% OFF</Text></View> : null}
      </Pressable>
      <Pressable onPress={onOpenDetails} accessibilityRole="button" accessibilityLabel={`View details for ${part.itemName}`} style={styles.productBody}>
        <Text style={styles.productBrand} numberOfLines={1}>{part.brand || 'Genuine part'}</Text>
        <Text style={styles.productName} numberOfLines={2}>{part.itemName}</Text>
        <View style={styles.productCategoryRow}>
          <Text style={styles.productCategory} numberOfLines={1}>{part.category}</Text>
          {compatible ? <Text style={styles.compatibleLabel}>Fits vehicle</Text> : null}
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.productPrice} numberOfLines={1}>{formatCurrency(part.sellingPrice)}</Text>
          {part.originalPrice && part.originalPrice > part.sellingPrice ? (
            <Text style={styles.productOriginalPrice} numberOfLines={1}>{formatCurrency(part.originalPrice)}</Text>
          ) : null}
        </View>
        <Text style={[styles.stockLabel, part.status === 'Low Stock' && styles.stockLow, part.status === 'Out Of Stock' && styles.stockUnavailable]} numberOfLines={1}>
          {part.status === 'Low Stock' ? `Only ${part.quantity} left` : part.status === 'Out Of Stock' ? 'Out of stock' : `${part.quantity} in stock`}
        </Text>
      </Pressable>
      <View style={styles.productActions}>
        <Pressable
          onPress={onAddToCart}
          disabled={part.status === 'Out Of Stock' || cartQuantity >= part.quantity}
          style={({ pressed }) => [styles.addButton, (part.status === 'Out Of Stock' || cartQuantity >= part.quantity) && styles.addButtonDisabled, pressed && part.status !== 'Out Of Stock' && cartQuantity < part.quantity && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={[styles.addButtonText, (part.status === 'Out Of Stock' || cartQuantity >= part.quantity) && styles.addButtonTextDisabled]}>
            {part.status === 'Out Of Stock' ? 'Unavailable' : cartQuantity >= part.quantity ? 'Max in cart' : added ? 'Added' : cartQuantity > 0 ? 'Add another' : 'Add to Cart'}
          </Text>
          {added ? <Check size={15} color="#ffffff" /> : part.status === 'Out Of Stock' || cartQuantity >= part.quantity ? null : <Plus size={15} color="#ffffff" />}
        </Pressable>
      </View>
    </View>
  );
};

const ProductImage = ({
  image,
  imageStyle,
  placeholderStyle,
  iconSize,
}: {
  image?: string;
  imageStyle: object;
  placeholderStyle: object;
  iconSize: number;
}) => {
  const [failed, setFailed] = useState(false);
  if (image && !failed) {
    return <Image source={{ uri: image }} style={imageStyle} resizeMode="contain" onError={() => setFailed(true)} />;
  }
  return <View style={placeholderStyle}><Package size={iconSize} color="#2563eb" /></View>;
};

const PartDetailsModal = ({ part, cartQuantity, onClose, onAddToCart }: { part: PublicPart | null; cartQuantity: number; onClose: () => void; onAddToCart: () => void }) => (
  <Modal visible={Boolean(part)} animationType="slide" onRequestClose={onClose}>
    {part ? (
      <View style={styles.detailsContainer}>
        <View style={styles.detailsHeader}>
          <Text style={styles.detailsHeaderTitle}>Part details</Text>
          <Pressable onPress={onClose} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Close part details"><X size={21} color="#334155" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.detailsContent} showsVerticalScrollIndicator={false}>
          <ProductImage image={part.image} imageStyle={styles.detailsImage} placeholderStyle={styles.detailsImagePlaceholder} iconSize={48} />
          {part.galleryImages?.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galleryRail}>
              {part.galleryImages.map((image, index) => <ProductImage key={`${image}-${index}`} image={image} imageStyle={styles.galleryImage} placeholderStyle={styles.galleryImagePlaceholder} iconSize={20} />)}
            </ScrollView>
          ) : null}
          <Text style={styles.detailsBrand}>{part.brand} · {part.category}</Text>
          <Text style={styles.detailsName}>{part.itemName}</Text>
          <View style={styles.detailsPriceRow}>
            <Text style={styles.detailsPrice}>{formatCurrency(part.sellingPrice)}</Text>
            {part.originalPrice && part.originalPrice > part.sellingPrice ? <Text style={styles.detailsOriginalPrice}>{formatCurrency(part.originalPrice)}</Text> : null}
          </View>
          <Text style={[styles.detailsStock, part.status === 'Out Of Stock' && styles.stockUnavailable]}>
            {part.status === 'Low Stock' ? `Only ${part.quantity} left` : part.status === 'Out Of Stock' ? 'Out of stock' : `${part.quantity} in stock`}
          </Text>
          <DetailRow label="SKU" value={part.sku} />
          <DetailRow label="Unit" value={part.unit} />
          {part.compatibleVehicles?.length ? <DetailRow label="Compatible vehicles" value={part.compatibleVehicles.join(', ')} /> : null}
          {part.warranty ? <DetailRow label="Warranty" value={part.warranty} /> : null}
          {part.specifications ? <DetailRow label="Specifications" value={part.specifications} /> : null}
          {part.fuelType ? <DetailRow label="Fuel type" value={part.fuelType} /> : null}
          {part.transmission ? <DetailRow label="Transmission" value={part.transmission} /> : null}
          {part.offerDetails ? <DetailRow label="Offer" value={part.offerDetails} /> : null}
          {part.fullDescription || part.description || part.shortDescription ? (
            <View style={styles.descriptionBlock}>
              <Text style={styles.detailLabel}>About this part</Text>
              <Text style={styles.descriptionText}>{part.fullDescription || part.description || part.shortDescription}</Text>
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.detailsFooter}>
          <View><Text style={styles.footerPriceLabel}>Price</Text><Text style={styles.footerPrice}>{formatCurrency(part.sellingPrice)}</Text></View>
          <Pressable
            style={[styles.detailsAddButton, (part.status === 'Out Of Stock' || cartQuantity >= part.quantity) && styles.addButtonDisabled]}
            disabled={part.status === 'Out Of Stock' || cartQuantity >= part.quantity}
            onPress={onAddToCart}
            accessibilityRole="button"
          >
            <Text style={[styles.detailsAddText, (part.status === 'Out Of Stock' || cartQuantity >= part.quantity) && styles.detailsAddTextDisabled]}>{part.status === 'Out Of Stock' ? 'Out of stock' : cartQuantity >= part.quantity ? 'Maximum quantity in cart' : cartQuantity > 0 ? 'Add another' : 'Add to Cart'}</Text>
            {part.status !== 'Out Of Stock' && cartQuantity < part.quantity ? <Plus size={17} color="#ffffff" /> : null}
          </Pressable>
        </View>
      </View>
    ) : null}
  </Modal>
);

const DetailRow = ({ label, value }: { label: string; value?: string }) => value ? (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
) : null;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  topBar: { minHeight: 70, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#0f172a', fontSize: 21, fontWeight: '800' },
  topBarSubtitle: { color: '#64748b', fontSize: 12, marginTop: 2 },
  headerCartButton: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  cartBadge: { position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#2563eb', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  cartBadgeText: { color: '#ffffff', fontSize: 10, lineHeight: 13, fontWeight: '800' },
  content: { paddingHorizontal: 14, paddingTop: 14 },
  listHeader: { marginBottom: 13 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  searchBox: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 11, backgroundColor: '#ffffff', paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, color: '#0f172a', fontSize: 13, paddingVertical: 0 },
  filterButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dbeafe', borderRadius: 11, backgroundColor: '#eff6ff' },
  filterButtonActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  vehicleCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, marginBottom: 16 },
  vehicleIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  vehicleCopy: { flex: 1, minWidth: 0 },
  vehicleLabel: { color: '#94a3b8', fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  vehicleName: { color: '#0f172a', fontSize: 13, fontWeight: '700', marginTop: 2 },
  vehiclePlate: { color: '#64748b', fontSize: 11, marginTop: 1 },
  changeVehicleButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5 },
  changeVehicleText: { color: '#2563eb', fontSize: 12, fontWeight: '700' },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: { color: '#0f172a', fontSize: 15, fontWeight: '800' },
  filterApplied: { color: '#2563eb', fontSize: 11, fontWeight: '700' },
  categoryRail: { gap: 7, paddingBottom: 15 },
  categoryChip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff' },
  categoryChipActive: { backgroundColor: '#1e40af', borderColor: '#1e40af' },
  categoryText: { color: '#475569', fontSize: 12, fontWeight: '600' },
  categoryTextActive: { color: '#ffffff' },
  resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10 },
  resultsCount: { color: '#64748b', fontSize: 12, fontWeight: '600' },
  inlineError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 10, borderRadius: 8, backgroundColor: '#fef2f2', marginBottom: 8 },
  inlineErrorText: { flex: 1, color: '#b42318', fontSize: 11 },
  inlineRetryText: { color: '#b42318', fontSize: 11, fontWeight: '800' },
  gridRow: { gap: 10, alignItems: 'stretch' },
  productCard: { flex: 1, minWidth: 0, marginBottom: 10, overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff' },
  productImage: { width: '100%', aspectRatio: 1.05, backgroundColor: '#ffffff' },
  productImagePlaceholder: { width: '100%', aspectRatio: 1.05, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  discountBadge: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 5, backgroundColor: '#ecfdf5' },
  discountBadgeText: { color: '#047857', fontSize: 9, fontWeight: '800' },
  productBody: { paddingHorizontal: 10, paddingTop: 9, paddingBottom: 3 },
  productActions: { paddingHorizontal: 10, paddingBottom: 10 },
  productBrand: { color: '#64748b', fontSize: 10, fontWeight: '600' },
  productName: { color: '#0f172a', fontSize: 12, lineHeight: 16, fontWeight: '700', minHeight: 32, marginTop: 3 },
  productCategoryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5, marginTop: 4 },
  productCategory: { color: '#94a3b8', fontSize: 10, flex: 1 },
  compatibleLabel: { color: '#047857', fontSize: 9, fontWeight: '700' },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 5, marginTop: 7 },
  productPrice: { color: '#0f172a', fontSize: 14, fontWeight: '800' },
  productOriginalPrice: { color: '#94a3b8', fontSize: 10, textDecorationLine: 'line-through' },
  stockLabel: { color: '#047857', fontSize: 10, fontWeight: '600', marginTop: 4 },
  stockLow: { color: '#b45309' },
  stockUnavailable: { color: '#b42318' },
  addButton: { minHeight: 34, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, backgroundColor: '#2563eb', borderRadius: 8, marginTop: 8, paddingHorizontal: 5 },
  addButtonDisabled: { backgroundColor: '#e2e8f0' },
  addButtonText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  addButtonTextDisabled: { color: '#64748b' },
  pressed: { opacity: 0.82 },
  stateCard: { minHeight: 190, alignItems: 'center', justifyContent: 'center', padding: 22, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, backgroundColor: '#ffffff', marginTop: 4 },
  stateTitle: { color: '#0f172a', fontSize: 15, fontWeight: '800', textAlign: 'center', marginTop: 10 },
  stateText: { color: '#64748b', fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 6 },
  emptyIcon: { width: 46, height: 46, borderRadius: 13, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  retryButton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#eff6ff', marginTop: 14 },
  retryText: { color: '#2563eb', fontSize: 12, fontWeight: '700' },
  cartBar: { position: 'absolute', left: 14, right: 14, bottom: 112, minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1, borderColor: '#dbeafe', borderRadius: 13, backgroundColor: '#ffffff', shadowColor: '#0f172a', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 7 },
  cartBarSummary: { flex: 1 },
  cartBarCount: { color: '#64748b', fontSize: 11 },
  cartBarTotal: { color: '#0f172a', fontSize: 15, fontWeight: '800', marginTop: 2 },
  viewCartButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#2563eb' },
  viewCartText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  toast: { position: 'absolute', top: 78, left: 16, right: 16, minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 10, backgroundColor: '#ecfdf5' },
  toastText: { flex: 1, color: '#065f46', fontSize: 12, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  sheet: { maxHeight: '75%', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: '#ffffff' },
  sheetHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sheetTitle: { color: '#0f172a', fontSize: 17, fontWeight: '800' },
  sheetClose: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#f8fafc' },
  optionRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  optionText: { flex: 1, color: '#334155', fontSize: 14, fontWeight: '600' },
  optionMeta: { color: '#64748b', fontSize: 12, marginTop: 3 },
  vehicleOptionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#eff6ff' },
  vehicleOptionCopy: { flex: 1 },
  noVehicleState: { alignItems: 'center', paddingVertical: 22, gap: 8 },
  detailsContainer: { flex: 1, backgroundColor: '#ffffff' },
  detailsHeader: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 17, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  detailsHeaderTitle: { color: '#0f172a', fontSize: 16, fontWeight: '800' },
  detailsContent: { padding: 16, paddingBottom: 25 },
  detailsImage: { width: '100%', aspectRatio: 1.35, backgroundColor: '#f8fafc', borderRadius: 12 },
  detailsImagePlaceholder: { width: '100%', aspectRatio: 1.35, backgroundColor: '#f1f5f9', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  galleryRail: { gap: 8, paddingTop: 10, paddingBottom: 6 },
  galleryImage: { width: 70, height: 70, borderRadius: 8, backgroundColor: '#f8fafc' },
  galleryImagePlaceholder: { width: 70, height: 70, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  detailsBrand: { color: '#64748b', fontSize: 12, fontWeight: '600', marginTop: 16 },
  detailsName: { color: '#0f172a', fontSize: 22, lineHeight: 28, fontWeight: '800', marginTop: 5 },
  detailsPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  detailsPrice: { color: '#0f172a', fontSize: 20, fontWeight: '800' },
  detailsOriginalPrice: { color: '#94a3b8', fontSize: 14, textDecorationLine: 'line-through' },
  detailsStock: { color: '#047857', fontSize: 12, fontWeight: '700', marginTop: 6, marginBottom: 14 },
  detailRow: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  detailLabel: { color: '#64748b', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  detailValue: { color: '#334155', fontSize: 13, lineHeight: 19, marginTop: 4 },
  descriptionBlock: { paddingTop: 13, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  descriptionText: { color: '#475569', fontSize: 13, lineHeight: 20, marginTop: 6 },
  detailsFooter: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0', backgroundColor: '#ffffff' },
  footerPriceLabel: { color: '#64748b', fontSize: 11 },
  footerPrice: { color: '#0f172a', fontSize: 17, fontWeight: '800', marginTop: 2 },
  detailsAddButton: { minHeight: 46, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9, backgroundColor: '#2563eb' },
  detailsAddText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  detailsAddTextDisabled: { color: '#64748b' },
});

export default PartsScreen;

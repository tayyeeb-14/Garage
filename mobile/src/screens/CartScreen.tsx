import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, ChevronRight, Minus, Package, Plus, ShoppingCart, Trash2, X } from 'lucide-react-native';
import { formatCurrency } from '../utils/currency';
import { PublicPart } from '../services/dashboardService';

export interface CartItem {
  part: PublicPart;
  quantity: number;
}

interface CartScreenProps {
  cartItems: CartItem[];
  onRemoveItem: (itemId: string) => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onCheckout: () => void;
  onBack: () => void;
}

const CartScreen = ({ cartItems, onRemoveItem, onUpdateQuantity, onCheckout, onBack }: CartScreenProps) => {
  const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(null);
  const [checkoutStarted, setCheckoutStarted] = useState(false);
  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const payableAmount = cartItems.reduce((sum, item) => sum + item.part.sellingPrice * item.quantity, 0);
  const listAmount = cartItems.reduce((sum, item) => {
    const listPrice = item.part.originalPrice && item.part.originalPrice > item.part.sellingPrice
      ? item.part.originalPrice
      : item.part.sellingPrice;
    return sum + listPrice * item.quantity;
  }, 0);
  const savings = listAmount - payableAmount;

  const confirmRemoval = () => {
    if (pendingRemovalId) onRemoveItem(pendingRemovalId);
    setPendingRemovalId(null);
  };

  const startCheckout = () => {
    if (!cartItems.length || checkoutStarted) return;
    setCheckoutStarted(true);
    onCheckout();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to spare parts">
          <ArrowLeft size={20} color="#0f172a" />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>My Cart</Text>
          <Text style={styles.itemCount}>{itemCount} {itemCount === 1 ? 'item' : 'items'}</Text>
        </View>
        <Pressable style={styles.continueButton} onPress={onBack} accessibilityRole="button">
          <Text style={styles.continueText}>Continue shopping</Text>
        </Pressable>
      </View>

      {cartItems.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}><ShoppingCart size={34} color="#2563eb" /></View>
          <Text style={styles.emptyTitle}>Your cart is empty</Text>
          <Text style={styles.emptyText}>Find the right parts for your next repair or service.</Text>
          <Pressable style={styles.browseButton} onPress={onBack} accessibilityRole="button">
            <Text style={styles.browseText}>Browse Spare Parts</Text>
            <ChevronRight size={18} color="#ffffff" />
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionTitle}>Selected parts</Text>
            {cartItems.map((item) => {
              const maxQuantity = Math.max(0, item.part.quantity);
              const lineTotal = item.part.sellingPrice * item.quantity;
              const originalPrice = item.part.originalPrice;
              const discountPercent = item.part.discountPercent ?? (
                originalPrice && originalPrice > item.part.sellingPrice
                  ? Math.round((1 - item.part.sellingPrice / originalPrice) * 100)
                  : 0
              );

              return (
                <View key={item.part._id} style={styles.itemCard}>
                  <CartItemImage item={item} />
                  <View style={styles.itemDetails}>
                    <View style={styles.itemHeading}>
                      <Text style={styles.itemName} numberOfLines={2}>{item.part.itemName}</Text>
                      <Pressable
                        onPress={() => setPendingRemovalId(item.part._id)}
                        style={styles.removeButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.part.itemName} from cart`}
                      >
                        <Trash2 size={17} color="#64748b" />
                      </Pressable>
                    </View>
                    <Text style={styles.itemMeta} numberOfLines={1}>
                      {[item.part.brand, item.part.category].filter(Boolean).join(' · ') || 'Spare part'}
                    </Text>
                    <Text style={styles.itemSubMeta} numberOfLines={1}>
                      {item.part.compatibleVehicles?.[0] || `SKU ${item.part.sku}`}
                    </Text>

                    <View style={styles.priceRow}>
                      <View style={styles.priceDetails}>
                        <Text style={styles.itemPrice}>{formatCurrency(item.part.sellingPrice)}</Text>
                        {originalPrice && originalPrice > item.part.sellingPrice ? (
                          <Text style={styles.originalPrice}>{formatCurrency(originalPrice)}</Text>
                        ) : null}
                        {discountPercent > 0 ? (
                          <Text style={styles.discountBadge}>{discountPercent}% off</Text>
                        ) : null}
                      </View>
                      <Text style={styles.lineTotal}>{formatCurrency(lineTotal)}</Text>
                    </View>

                    <View style={styles.itemBottomRow}>
                      <Text style={styles.stockText}>{maxQuantity} in stock</Text>
                      <View style={styles.quantityControl}>
                        <Pressable
                          style={styles.quantityButton}
                          onPress={() => item.quantity === 1
                            ? setPendingRemovalId(item.part._id)
                            : onUpdateQuantity(item.part._id, item.quantity - 1)}
                          accessibilityRole="button"
                          accessibilityLabel={item.quantity === 1 ? 'Remove item' : 'Decrease quantity'}
                        >
                          {item.quantity === 1 ? <X size={15} color="#334155" /> : <Minus size={15} color="#334155" />}
                        </Pressable>
                        <Text style={styles.quantityValue}>{item.quantity}</Text>
                        <Pressable
                          style={[styles.quantityButton, item.quantity >= maxQuantity && styles.quantityButtonDisabled]}
                          onPress={() => onUpdateQuantity(item.part._id, Math.min(maxQuantity, item.quantity + 1))}
                          disabled={item.quantity >= maxQuantity}
                          accessibilityRole="button"
                          accessibilityLabel="Increase quantity"
                        >
                          <Plus size={15} color={item.quantity >= maxQuantity ? '#94a3b8' : '#334155'} />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Order summary</Text>
              <SummaryRow label="Items subtotal" value={formatCurrency(listAmount)} />
              {savings > 0 ? <SummaryRow label="Part discounts" value={`− ${formatCurrency(savings)}`} valueStyle={styles.savingsValue} /> : null}
              <View style={styles.summaryDivider} />
              <SummaryRow label="Total payable" value={formatCurrency(payableAmount)} valueStyle={styles.summaryTotal} />
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.footerTotal}>
              <Text style={styles.footerLabel}>Total payable</Text>
              <Text style={styles.footerAmount}>{formatCurrency(payableAmount)}</Text>
              <Text style={styles.footerCount}>{itemCount} {itemCount === 1 ? 'part' : 'parts'} selected</Text>
            </View>
            <Pressable
              style={styles.checkoutButton}
              onPress={startCheckout}
              disabled={checkoutStarted || !cartItems.length}
              accessibilityRole="button"
            >
              <Text style={styles.checkoutText}>{checkoutStarted ? 'Opening checkout…' : 'Proceed to Checkout'}</Text>
              <ChevronRight size={19} color="#ffffff" />
            </Pressable>
          </View>
        </>
      )}

      <Modal
        visible={pendingRemovalId !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingRemovalId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmIcon}><Trash2 size={20} color="#b42318" /></View>
            <Text style={styles.confirmTitle}>Remove this part?</Text>
            <Text style={styles.confirmText}>This item will be removed from your cart.</Text>
            <View style={styles.confirmActions}>
              <Pressable style={styles.cancelButton} onPress={() => setPendingRemovalId(null)} accessibilityRole="button">
                <Text style={styles.cancelText}>Keep item</Text>
              </Pressable>
              <Pressable style={styles.confirmRemoveButton} onPress={confirmRemoval} accessibilityRole="button">
                <Text style={styles.confirmRemoveText}>Remove</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const CartItemImage = ({ item }: { item: CartItem }) => {
  const [imageFailed, setImageFailed] = useState(false);

  return item.part.image && !imageFailed ? (
    <Image source={{ uri: item.part.image }} style={styles.itemImage} resizeMode="cover" onError={() => setImageFailed(true)} />
  ) : (
    <View style={styles.itemImagePlaceholder}>
      <Package size={28} color="#2563eb" />
    </View>
  );
};

const SummaryRow = ({ label, value, valueStyle }: { label: string; value: string; valueStyle?: object }) => (
  <View style={styles.summaryRow}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text style={[styles.summaryValue, valueStyle]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  backButton: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
  headerCopy: { flex: 1, marginLeft: 12 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  itemCount: { color: '#64748b', fontSize: 12, marginTop: 2 },
  continueButton: { minHeight: 42, justifyContent: 'center', paddingLeft: 8 },
  continueText: { color: '#2563eb', fontWeight: '700', fontSize: 13 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 36 },
  emptyIcon: { width: 72, height: 72, borderRadius: 22, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  emptyText: { color: '#64748b', fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 300, marginBottom: 22 },
  browseButton: { minHeight: 48, borderRadius: 10, paddingHorizontal: 18, backgroundColor: '#2563eb', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  browseText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a', marginBottom: 12 },
  itemCard: { flexDirection: 'row', gap: 12, padding: 12, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, marginBottom: 10 },
  itemImage: { width: 88, height: 88, borderRadius: 10, backgroundColor: '#f1f5f9' },
  itemImagePlaceholder: { width: 88, height: 88, borderRadius: 10, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  itemDetails: { flex: 1, minWidth: 0 },
  itemHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  itemName: { flex: 1, color: '#0f172a', fontWeight: '700', fontSize: 14, lineHeight: 19 },
  removeButton: { width: 30, height: 30, marginTop: -4, marginRight: -4, alignItems: 'center', justifyContent: 'center' },
  itemMeta: { color: '#475569', fontSize: 12, marginTop: 2 },
  itemSubMeta: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  priceDetails: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  itemPrice: { color: '#0f172a', fontWeight: '800', fontSize: 14 },
  originalPrice: { color: '#94a3b8', textDecorationLine: 'line-through', fontSize: 11 },
  discountBadge: { color: '#047857', backgroundColor: '#ecfdf5', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: 10, fontWeight: '700' },
  lineTotal: { color: '#0f172a', fontSize: 12, fontWeight: '700' },
  itemBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  stockText: { color: '#64748b', fontSize: 11 },
  quantityControl: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, height: 30 },
  quantityButton: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  quantityButtonDisabled: { backgroundColor: '#f8fafc' },
  quantityValue: { minWidth: 26, textAlign: 'center', color: '#0f172a', fontSize: 12, fontWeight: '700' },
  summaryCard: { padding: 16, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, backgroundColor: '#ffffff', marginTop: 4 },
  summaryTitle: { color: '#0f172a', fontSize: 15, fontWeight: '800', marginBottom: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 12 },
  summaryLabel: { color: '#64748b', fontSize: 13 },
  summaryValue: { color: '#334155', fontSize: 13, fontWeight: '600' },
  savingsValue: { color: '#047857' },
  summaryDivider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 3 },
  summaryTotal: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  footerTotal: { minWidth: 108 },
  footerLabel: { color: '#64748b', fontSize: 11 },
  footerAmount: { color: '#0f172a', fontSize: 17, fontWeight: '800', marginTop: 2 },
  footerCount: { color: '#94a3b8', fontSize: 10, marginTop: 2 },
  checkoutButton: { flex: 1, minHeight: 48, borderRadius: 10, paddingHorizontal: 12, backgroundColor: '#2563eb', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  checkoutText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirmCard: { width: '100%', maxWidth: 360, borderRadius: 16, backgroundColor: '#ffffff', padding: 20, borderWidth: 1, borderColor: '#e2e8f0' },
  confirmIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fef2f2', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  confirmTitle: { color: '#0f172a', fontWeight: '800', fontSize: 17 },
  confirmText: { color: '#64748b', fontSize: 13, lineHeight: 20, marginTop: 6 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 },
  cancelButton: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8 },
  cancelText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  confirmRemoveButton: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#b42318', borderRadius: 8 },
  confirmRemoveText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
});

export default CartScreen;

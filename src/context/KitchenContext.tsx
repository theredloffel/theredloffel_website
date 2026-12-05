"use client";

import { useCart } from "./CartContext";
import { useMenu } from "./MenuContext";
import { useOrders } from "./OrderContext";
import { useUser } from "./UserContext";
import { useUI } from "./UIContext";
import { useAdmin } from "./AdminContext";
import { MenuItem, CartItem, Order, OrderStatus, Rider, UserProfile, OrderAddress, Category, SavedLocation, Coupon } from "@/types";

/**
 * Backward-compatible hook that aggregates all split contexts.
 * Existing components using useKitchen() will continue to work.
 */
export function useKitchen() {
  const cart = useCart();
  const menu = useMenu();
  const orders = useOrders();
  const user = useUser();
  const ui = useUI();
  const admin = useAdmin();

  return {
    // Menu & Categories
    menuItems: menu.menuItems,
    selectedCategory: menu.selectedCategory,
    setSelectedCategory: menu.setSelectedCategory,
    toggleAvailability: menu.toggleAvailability,
    updateItemPrice: menu.updateItemPrice,
    updateItemDetails: menu.updateItemDetails,

    // Cart
    cart: cart.cart,
    addToCart: cart.addToCart,
    removeFromCart: cart.removeFromCart,
    updateCartQuantity: cart.updateCartQuantity,
    clearCart: cart.clearCart,
    cartCount: cart.cartCount,
    cartSubtotal: cart.cartSubtotal,
    deliveryType: cart.deliveryType,
    setDeliveryType: cart.setDeliveryType,
    cookingNotes: cart.cookingNotes,
    setCookingNotes: cart.setCookingNotes,
    deliveryFee: cart.deliveryFee,
    tax: cart.tax,
    packagingCharge: cart.packagingCharge,
    grandTotal: cart.grandTotal,

    // Delivery Fee & Coupons
    baseDeliveryCharge: cart.baseDeliveryCharge,
    updateBaseDeliveryCharge: cart.updateBaseDeliveryCharge,
    freeDeliveryThreshold: cart.freeDeliveryThreshold,
    updateFreeDeliveryThreshold: cart.updateFreeDeliveryThreshold,
    coupons: cart.coupons,
    addCoupon: cart.addCoupon,
    removeCoupon: cart.removeCoupon,
    toggleCouponStatus: cart.toggleCouponStatus,
    appliedCoupon: cart.appliedCoupon,
    applyCoupon: cart.applyCoupon,
    removeAppliedCoupon: cart.removeAppliedCoupon,
    couponDiscount: cart.couponDiscount,

    // Orders
    orders: orders.orders,
    userOrders: orders.userOrders,
    placeOrder: orders.placeOrder,
    updateOrderStatus: orders.updateOrderStatus,
    assignRider: orders.assignRider,
    sendRiderWhatsApp: orders.sendRiderWhatsApp,
    retryWhatsApp: orders.retryWhatsApp,

    // Riders
    riders: admin.riders,
    addRider: admin.addRider,
    removeRider: admin.removeRider,

    // User Auth
    user: user.user,
    loginWithPhone: user.loginWithPhone,
    logout: user.logout,

    // Modals & UI States
    isCartOpen: ui.isCartOpen,
    setIsCartOpen: ui.setIsCartOpen,
    isAuthOpen: ui.isAuthOpen,
    setIsAuthOpen: ui.setIsAuthOpen,
    isCheckoutOpen: ui.isCheckoutOpen,
    setIsCheckoutOpen: ui.setIsCheckoutOpen,
    isOrderHistoryOpen: ui.isOrderHistoryOpen,
    setIsOrderHistoryOpen: ui.setIsOrderHistoryOpen,
    selectedTrackingOrderId: ui.selectedTrackingOrderId,
    setSelectedTrackingOrderId: ui.setSelectedTrackingOrderId,
    activeOrderId: ui.activeOrderId,
    setActiveOrderId: ui.setActiveOrderId,
    isLocationModalOpen: ui.isLocationModalOpen,
    setIsLocationModalOpen: ui.setIsLocationModalOpen,
    isMapPickerOpen: ui.isMapPickerOpen,
    setIsMapPickerOpen: ui.setIsMapPickerOpen,
    openMapPicker: ui.openMapPicker,
    mapPickerCallback: ui.mapPickerCallback,

    // Search & Dietary Quick Filters
    searchQuery: ui.searchQuery,
    setSearchQuery: ui.setSearchQuery,
    isVegOnly: ui.isVegOnly,
    setIsVegOnly: ui.setIsVegOnly,
    locationLabel: user.locationLabel,
    setLocationLabel: user.setLocationLabel,
    locationAddress: user.locationAddress,
    setLocationAddress: user.setLocationAddress,
    savedLocations: user.savedLocations,
    addSavedLocation: user.addSavedLocation,
    removeSavedLocation: user.removeSavedLocation,

    // Store Operational Status
    isStoreOpen: admin.isStoreOpen,
    setIsStoreOpen: admin.setIsStoreOpen,
    toggleStoreOpen: admin.toggleStoreOpen,

    // Admin Order Search
    adminOrderSearch: admin.adminOrderSearch,
    setAdminOrderSearch: admin.setAdminOrderSearch,

    // Notifications
    toasts: ui.toasts,
    showToast: ui.showToast,
  };
}

// Re-export types for backward compatibility
export type { MenuItem, CartItem, Order, OrderStatus, Rider, UserProfile, OrderAddress, Category, SavedLocation, Coupon };
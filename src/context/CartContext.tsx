"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { MenuItem, CartItem, Coupon } from "@/types";
import { DEFAULT_DELIVERY_CHARGE, DEFAULT_FREE_DELIVERY_THRESHOLD } from "@/data/mockData";
import { couponService, settingsService } from "@backend";
import { useUI } from "./UIContext";
import { useMenu } from "./MenuContext";

interface CartContextType {
  cart: CartItem[];
  addToCart: (item: MenuItem) => void;
  removeFromCart: (itemId: string) => void;
  updateCartQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  deliveryType: "Delivery" | "Pickup";
  setDeliveryType: (type: "Delivery" | "Pickup") => void;
  cookingNotes: string;
  setCookingNotes: (notes: string) => void;
  deliveryFee: number;
  tax: number;
  packagingCharge: number;
  grandTotal: number;
  baseDeliveryCharge: number;
  updateBaseDeliveryCharge: (charge: number) => void;
  freeDeliveryThreshold: number;
  updateFreeDeliveryThreshold: (threshold: number) => void;
  coupons: Coupon[];
  addCoupon: (coupon: Omit<Coupon, "id">) => void;
  removeCoupon: (couponId: string) => void;
  toggleCouponStatus: (couponId: string) => void;
  appliedCoupon: Coupon | null;
  applyCoupon: (couponCode: string) => { success: boolean; message: string };
  removeAppliedCoupon: () => void;
  couponDiscount: number;
  settingsRevision: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

// Internal context for accessing user (for localStorage keys) - uses a ref for mutability
type UserRefValue = { current: { user: { phone: string; isLoggedIn: boolean } | null } };
export const UserRefContext = createContext<UserRefValue>({ current: { user: null } });

export function CartProvider({ children }: { children: React.ReactNode }) {
  const userRef = React.useContext(UserRefContext);
  const user = userRef.current?.user;
  const { isCartOpen, isCheckoutOpen } = useUI();
  const { menuItems } = useMenu();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [deliveryType, setDeliveryType] = useState<"Delivery" | "Pickup">("Delivery");
  const [cookingNotes, setCookingNotes] = useState<string>("");
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  const [baseDeliveryCharge, setBaseDeliveryCharge] = useState<number>(DEFAULT_DELIVERY_CHARGE);

  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState<number>(DEFAULT_FREE_DELIVERY_THRESHOLD);

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settingsRevision, setSettingsRevision] = useState<number>(0);

  const saveCoupons = (newCoupons: Coupon[]) => {
    setCoupons(newCoupons);
  };

  const syncCouponsFromBackend = useCallback(async () => {
    const { coupons: remoteCoupons, error } = await couponService.fetchCoupons();
    if (error) return;
    setCoupons(remoteCoupons);
    setAppliedCoupon((prev) => {
      if (!prev) return null;
      return remoteCoupons.find((c) => c.id === prev.id && c.isActive) || null;
    });
  }, []);

  const syncSettingsFromBackend = useCallback(async () => {
    const { baseDeliveryCharge: remoteFee, freeDeliveryThreshold: remoteThreshold, error } =
      await settingsService.fetchSettings();
    if (error) return;
    if (remoteFee !== undefined) {
      setBaseDeliveryCharge(remoteFee);
    }
    if (remoteThreshold !== undefined) {
      setFreeDeliveryThreshold(remoteThreshold);
    }
  }, []);

  // Fetch live coupons & delivery settings from Supabase on mount and subscribe to realtime updates
  useEffect(() => {
    let isMounted = true;

    try {
      localStorage.removeItem("lebistro_coupons");
      localStorage.removeItem("lebistro_delivery_charge");
      localStorage.removeItem("lebistro_free_delivery_threshold");
    } catch {}

    const loadInitial = async () => {
      if (!isMounted) return;
      await Promise.all([syncCouponsFromBackend(), syncSettingsFromBackend()]);
    };
    loadInitial();

    const unsubCoupons = couponService.subscribeToCoupons({
      onChange: () => {
        if (isMounted) syncCouponsFromBackend();
      },
    });

    const unsubSettings = settingsService.subscribeToSettings({
      onChange: () => {
        if (isMounted) {
          syncSettingsFromBackend();
          setSettingsRevision((v) => v + 1);
        }
      },
    });

    return () => {
      isMounted = false;
      unsubCoupons();
      unsubSettings();
    };
  }, [syncCouponsFromBackend, syncSettingsFromBackend]);

  // Refresh coupons & settings when CartDrawer or CheckoutModal is open, on window focus, and periodically while open
  useEffect(() => {
    if (isCartOpen || isCheckoutOpen) {
      syncCouponsFromBackend();
      syncSettingsFromBackend();
    }

    const handleFocus = () => {
      syncCouponsFromBackend();
      syncSettingsFromBackend();
    };
    window.addEventListener("focus", handleFocus);

    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (isCartOpen || isCheckoutOpen) {
      intervalId = setInterval(() => {
        syncCouponsFromBackend();
        syncSettingsFromBackend();
      }, 5000);
    }

    return () => {
      window.removeEventListener("focus", handleFocus);
      if (intervalId) clearInterval(intervalId);
    };
  }, [isCartOpen, isCheckoutOpen, syncCouponsFromBackend, syncSettingsFromBackend]);

  // Keep cart item prices in sync with live menuItems from Supabase
  useEffect(() => {
    if (menuItems.length === 0) return;
    const liveMap = new Map(menuItems.map((m) => [m.id, m]));
    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const updated = prev.map((ci) => {
        const liveItem = liveMap.get(ci.item.id);
        if (
          liveItem &&
          (ci.item.price !== liveItem.price ||
            ci.item.name !== liveItem.name ||
            ci.item.isAvailable !== liveItem.isAvailable)
        ) {
          changed = true;
          return { ...ci, item: { ...ci.item, ...liveItem } };
        }
        return ci;
      });
      return changed ? updated : prev;
    });
  }, [menuItems]);

  // Load cart from localStorage on mount
  useEffect(() => {
    if (user?.isLoggedIn && user.phone) {
      const cleanPhone = user.phone.replace(/\D/g, "");
      if (cleanPhone) {
        const savedUserCart = localStorage.getItem(`lebistro_cart_${cleanPhone}`) || localStorage.getItem("lebistro_cart");
        if (savedUserCart) {
          try {
            setCart(JSON.parse(savedUserCart));
          } catch {}
        }
      }
    }
  }, [user?.isLoggedIn, user?.phone]);

  // Save cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("lebistro_cart", JSON.stringify(cart));
      if (user?.isLoggedIn && user.phone) {
        const cleanPhone = user.phone.replace(/\D/g, "");
        if (cleanPhone) {
          localStorage.setItem(`lebistro_cart_${cleanPhone}`, JSON.stringify(cart));
        }
      }
    } catch {}
  }, [cart, user?.isLoggedIn, user?.phone]);

  const addToCart = (item: MenuItem) => {
    if (!item.isAvailable) {
      // Toast will be shown by UI context
      return;
    }
    setCart((prev) => {
      const existing = prev.find((ci) => ci.item.id === item.id);
      if (existing) {
        return prev.map((ci) =>
          ci.item.id === item.id ? { ...ci, quantity: ci.quantity + 1 } : ci
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => {
      const existing = prev.find((ci) => ci.item.id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map((ci) =>
          ci.item.id === itemId ? { ...ci, quantity: ci.quantity - 1 } : ci
        );
      }
      return prev.filter((ci) => ci.item.id !== itemId);
    });
  };

  const updateCartQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((ci) => ci.item.id !== itemId));
    } else {
      setCart((prev) =>
        prev.map((ci) => (ci.item.id === itemId ? { ...ci, quantity } : ci))
      );
    }
  };

  const clearCart = () => {
    setCart([]);
    try {
      localStorage.removeItem("lebistro_cart");
      if (user?.phone) {
        const clean = user.phone.replace(/\D/g, "");
        if (clean) localStorage.removeItem(`lebistro_cart_${clean}`);
      }
    } catch {}
  };

  const cartCount = useMemo(() => {
    return cart.reduce((acc, curr) => acc + curr.quantity, 0);
  }, [cart]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((acc, curr) => acc + curr.item.price * curr.quantity, 0);
  }, [cart]);

  const updateBaseDeliveryCharge = (charge: number) => {
    const val = Math.max(0, Math.round(charge));
    setBaseDeliveryCharge(val);
    settingsService.updateDeliveryCharge(val).then(({ error }) => {
      if (error) syncSettingsFromBackend();
    });
  };

  const updateFreeDeliveryThreshold = (threshold: number) => {
    const val = Math.max(0, Math.round(threshold));
    setFreeDeliveryThreshold(val);
    settingsService.updateFreeDeliveryThreshold(val).then(({ error }) => {
      if (error) syncSettingsFromBackend();
    });
  };

  const addCoupon = (couponData: Omit<Coupon, "id">) => {
    const newCoupon: Coupon = {
      ...couponData,
      id: `cp-${Date.now()}`,
      code: couponData.code.toUpperCase().trim(),
    };
    const updated = [newCoupon, ...coupons];
    saveCoupons(updated);
    couponService.addCoupon(newCoupon).then(({ error }) => {
      if (error) syncCouponsFromBackend();
    });
  };

  const removeCoupon = (couponId: string) => {
    const target = coupons.find((c) => c.id === couponId);
    if (target?.isDefault) {
      return;
    }
    const updated = coupons.filter((c) => c.id !== couponId);
    saveCoupons(updated);
    if (appliedCoupon?.id === couponId) {
      setAppliedCoupon(null);
    }
    couponService.removeCoupon(couponId).then(({ error }) => {
      if (error) syncCouponsFromBackend();
    });
  };

  const toggleCouponStatus = (couponId: string) => {
    let targetState = false;
    const updated = coupons.map((c) => {
      if (c.id === couponId) {
        targetState = !c.isActive;
        return { ...c, isActive: targetState };
      }
      return c;
    });
    saveCoupons(updated);
    if (!targetState && appliedCoupon?.id === couponId) {
      setAppliedCoupon(null);
    }
    couponService.toggleCouponStatus(couponId, targetState).then(({ error }) => {
      if (error) syncCouponsFromBackend();
    });
  };

  const applyCoupon = (code: string): { success: boolean; message: string } => {
    const clean = code.trim().toUpperCase();
    const found = coupons.find((c) => c.code.toUpperCase() === clean && c.isActive);

    if (!found) {
      return { success: false, message: "Invalid or inactive coupon code" };
    }

    if (cartSubtotal < found.minOrderAmount) {
      const msg = `Minimum order of ₹${found.minOrderAmount} required for ${found.code}`;
      return { success: false, message: msg };
    }

    setAppliedCoupon(found);
    return { success: true, message: `Coupon ${found.code} applied!` };
  };

  const removeAppliedCoupon = () => {
    setAppliedCoupon(null);
  };

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || cartSubtotal === 0) return 0;
    if (cartSubtotal < appliedCoupon.minOrderAmount) return 0;

    if (appliedCoupon.discountType === "flat") {
      return Math.min(appliedCoupon.discountValue, cartSubtotal);
    }
    if (appliedCoupon.discountType === "percentage") {
      const disc = Math.round(cartSubtotal * (appliedCoupon.discountValue / 100));
      return appliedCoupon.maxDiscount ? Math.min(disc, appliedCoupon.maxDiscount) : disc;
    }
    return 0;
  }, [appliedCoupon, cartSubtotal]);

  const packagingCharge = cartSubtotal > 0 ? 7 : 0;
  const tax = 0;

  const deliveryFee = useMemo(() => {
    if (cartSubtotal === 0 || deliveryType === "Pickup") return 0;

    if (
      cartSubtotal >= freeDeliveryThreshold ||
      (appliedCoupon &&
        appliedCoupon.discountType === "free_delivery" &&
        cartSubtotal >= appliedCoupon.minOrderAmount)
    ) {
      return 0;
    }

    return baseDeliveryCharge;
  }, [cartSubtotal, deliveryType, freeDeliveryThreshold, appliedCoupon, baseDeliveryCharge]);

  const grandTotal =
    cartSubtotal > 0
      ? Math.max(0, cartSubtotal - couponDiscount) + packagingCharge + deliveryFee
      : 0;

  return (
    <CartContext.Provider
        value={{
          cart,
          addToCart,
          removeFromCart,
          updateCartQuantity,
          clearCart,
          cartCount,
          cartSubtotal,
          deliveryType,
          setDeliveryType,
          cookingNotes,
          setCookingNotes,
          deliveryFee,
          tax,
          packagingCharge,
          grandTotal,
          baseDeliveryCharge,
          updateBaseDeliveryCharge,
          freeDeliveryThreshold,
          updateFreeDeliveryThreshold,
          coupons,
          addCoupon,
          removeCoupon,
          toggleCouponStatus,
          appliedCoupon,
          applyCoupon,
          removeAppliedCoupon,
          couponDiscount,
          settingsRevision,
        }}
      >
        {children}
      </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}

// Helper to access user from within cart context if needed
export function useUserRef() {
  return useContext(UserRefContext);
}
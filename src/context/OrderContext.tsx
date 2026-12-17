"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Order, OrderStatus, Rider, OrderAddress } from "@/types";
import { INITIAL_ORDERS } from "@/data/mockData";
import { orderService, settingsService } from "@backend";
import { sendBrowserNotification } from "@/lib/pushNotifications";
import { useCart } from "./CartContext";
import { useUser } from "./UserContext";
import { useUI } from "./UIContext";

interface OrderContextType {
  orders: Order[];
  userOrders: Order[];
  placeOrder: (details: {
    customerName: string;
    customerPhone: string;
    address?: OrderAddress;
    paymentMethod: "Cash on Delivery (COD)" | "Online UPI / Cards";
    whatsAppOptIn: boolean;
  }) => Order;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus, rejectionReason?: string, silent?: boolean) => void;
  assignRider: (orderId: string, riderId: string, silent?: boolean) => void;
  sendRiderWhatsApp: (orderId: string) => void;
  retryWhatsApp: (orderId: string) => void;
  refreshOrders: () => Promise<void>;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

// Ref context for orders (to break circular dependency with UserProvider)
type OrdersRefValue = { current: Order[] };
export const OrdersRefContext = createContext<OrdersRefValue>({ current: [] });

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const { cart, cartSubtotal, packagingCharge, deliveryFee, grandTotal, deliveryType, cookingNotes, setCookingNotes, removeAppliedCoupon, clearCart } = useCart();
  const { user } = useUser();
  const {
    activeOrderId,
    isOrderHistoryOpen,
    setActiveOrderId,
    setSelectedTrackingOrderId,
    setIsCheckoutOpen,
    setIsCartOpen,
    setIsOrderHistoryOpen,
    showToast,
  } = useUI();

  const userPhoneRef = useRef(user?.phone || "");
  useEffect(() => {
    userPhoneRef.current = user?.phone || "";
  }, [user?.phone]);

  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const setActiveOrderIdRef = useRef(setActiveOrderId);
  useEffect(() => {
    setActiveOrderIdRef.current = setActiveOrderId;
  }, [setActiveOrderId]);

  const ordersRef = React.useContext(OrdersRefContext);

  const handleOrderStatusTransition = useCallback((prevOrder: Order | undefined, updatedOrder: Order) => {
    if (prevOrder && prevOrder.status !== updatedOrder.status) {
      const userPhoneClean = (userPhoneRef.current || "").replace(/\D/g, "");
      const orderPhoneClean = (updatedOrder.customerPhone || "").replace(/\D/g, "");
      if (userPhoneClean && orderPhoneClean && (userPhoneClean.endsWith(orderPhoneClean) || orderPhoneClean.endsWith(userPhoneClean))) {
        if (updatedOrder.status === "Order Accepted" || updatedOrder.status === "Preparing") {
          showToastRef.current(`Your order #${updatedOrder.id} is confirmed and preparing! 🍳`, "success");
          sendBrowserNotification(`🍳 Order #${updatedOrder.id} Confirmed!`, {
            body: "Your order is confirmed and hot dishes are being prepared in the kitchen.",
          });
        } else if (updatedOrder.status === "Rejected") {
          showToastRef.current(
            `Your order #${updatedOrder.id} is rejected due to: ${updatedOrder.rejectionReason || "out of stock"}`,
            "warning"
          );
          sendBrowserNotification(`❌ Order #${updatedOrder.id} Rejected`, {
            body: `Order rejected due to: ${updatedOrder.rejectionReason || "out of stock"}`,
          });
        } else if (updatedOrder.status === "In the Road" || updatedOrder.status === "Out for Delivery") {
          showToastRef.current(
            `Your order is out for delivery - Order ID: #${updatedOrder.id} - Amount: ₹${updatedOrder.total}`,
            "info"
          );
          sendBrowserNotification(`🛵 Order #${updatedOrder.id} Out for Delivery!`, {
            body: `Your order is out for delivery - Amount: ₹${updatedOrder.total}`,
          });
        }
      }
    }
    if (updatedOrder.status === "Delivered" || updatedOrder.status === "Rejected") {
      setActiveOrderIdRef.current((prevId) => {
        if (prevId === updatedOrder.id) {
          try {
            localStorage.removeItem("lebistro_active_order_id");
          } catch {}
          return null;
        }
        return prevId;
      });
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    const { orders: remoteOrders, error } = await orderService.fetchOrders();
    if (error) return;
    const prevById = new Map(ordersRef.current.map((o) => [o.id, o]));
    remoteOrders.forEach((remoteOrder) => {
      handleOrderStatusTransition(prevById.get(remoteOrder.id), remoteOrder);
    });
    setOrders((prev) => {
      const remoteIds = new Set(remoteOrders.map((o) => o.id));
      const now = Date.now();
      const pendingLocal = prev.filter(
        (o) => !remoteIds.has(o.id) && o.createdTimestamp && now - o.createdTimestamp < 15000
      );
      return pendingLocal.length > 0 ? [...pendingLocal, ...remoteOrders] : remoteOrders;
    });
  }, [ordersRef, handleOrderStatusTransition]);

  // Load orders from localStorage & backend on mount
  useEffect(() => {
    let isMounted = true;
    const savedOrders = localStorage.getItem("lebistro_orders");
    if (savedOrders) {
      try {
        setOrders(JSON.parse(savedOrders));
      } catch {}
    }

    const loadOrders = async () => {
      if (!isMounted) return;
      await refreshOrders();
    };
    loadOrders();

    return () => {
      isMounted = false;
    };
  }, [refreshOrders]);

  // Refresh orders when order modal opens, on window focus, and periodically while tracking an active order
  useEffect(() => {
    if (isOrderHistoryOpen) {
      refreshOrders();
    }

    const handleFocus = () => {
      if (activeOrderId || isOrderHistoryOpen) {
        refreshOrders();
      }
    };
    window.addEventListener("focus", handleFocus);

    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (activeOrderId || isOrderHistoryOpen) {
      intervalId = setInterval(() => {
        refreshOrders();
      }, 5000);
    }

    return () => {
      window.removeEventListener("focus", handleFocus);
      if (intervalId) clearInterval(intervalId);
    };
  }, [activeOrderId, isOrderHistoryOpen, refreshOrders]);

  // Save orders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("lebistro_orders", JSON.stringify(orders));
    } catch {}
  }, [orders]);

  // Update ordersRef when orders change
  React.useEffect(() => {
    ordersRef.current = orders;
  }, [orders, ordersRef]);

  // Real-time subscriptions (created once on mount so channel is never torn down/lost)
  useEffect(() => {
    let isMounted = true;
    const unsubOrders = orderService.subscribeToOrders({
      onInsert: (newOrder) => {
        if (!isMounted) return;
        setOrders((prev) => {
          if (prev.some((o) => o.id === newOrder.id)) return prev;
          return [newOrder, ...prev];
        });
      },
      onUpdate: (updatedOrder) => {
        if (!isMounted) return;
        const prevOrder = ordersRef.current.find((o) => o.id === updatedOrder.id);
        handleOrderStatusTransition(prevOrder, updatedOrder);
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updatedOrder.id);
          return exists
            ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
            : [updatedOrder, ...prev];
        });
      },
      onDelete: (deletedId) => {
        if (!isMounted) return;
        setOrders((prev) => prev.filter((o) => o.id !== deletedId));
      },
    });
    return () => {
      isMounted = false;
      unsubOrders();
    };
  }, [ordersRef, handleOrderStatusTransition]);

  const userOrders = useMemo(() => {
    if (!user?.isLoggedIn || !user?.phone) {
      return [];
    }
    const cleanUserPhone = user.phone.replace(/\D/g, "");
    if (!cleanUserPhone) return [];
    return orders.filter((o) => {
      const cleanOPhone = o.customerPhone.replace(/\D/g, "");
      return cleanOPhone.endsWith(cleanUserPhone) || cleanUserPhone.endsWith(cleanOPhone);
    });
  }, [orders, user?.isLoggedIn, user?.phone]);

  const placeOrder = (details: {
    customerName: string;
    customerPhone: string;
    address?: OrderAddress;
    paymentMethod: "Cash on Delivery (COD)" | "Online UPI / Cards";
    whatsAppOptIn: boolean;
  }): Order => {
    const existingOrderIds = new Set(orders.map((o) => o.id));
    let newOrderId = "";
    do {
      const timePart = Date.now().toString(36).toUpperCase();
      const randomPart = Math.random().toString(36).substring(2, 5).padEnd(3, "0").toUpperCase();
      newOrderId = `ORD-${timePart}${randomPart}`;
    } while (existingOrderIds.has(newOrderId));
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const newOrder: Order = {
      id: newOrderId,
      createdAt: "Just now",
      createdTimestamp: Date.now(),
      date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      customerName: details.customerName,
      customerPhone: details.customerPhone,
      orderType: deliveryType,
      items: cart.map((ci) => ({
        itemId: ci.item.id,
        name: ci.item.name,
        price: ci.item.price,
        quantity: ci.quantity,
        dietary: ci.item.dietary,
      })),
      subtotal: cartSubtotal,
      packagingCharge,
      tax: 0,
      deliveryFee,
      total: grandTotal,
      status: "Order Received",
      cookingNotes: cookingNotes.trim() || undefined,
      address: deliveryType === "Delivery" ? details.address : undefined,
      paymentMethod: details.paymentMethod,
      paymentStatus: details.paymentMethod === "Online UPI / Cards" ? "Paid" : "Pending",
      whatsAppNotificationStatus: details.whatsAppOptIn ? "Delivered" : "Sent",
      whatsAppOptIn: details.whatsAppOptIn,
      whatsAppSentTimestamp: nowTime,
    };

    setOrders((prev) => [newOrder, ...prev]);
    orderService.createOrder(newOrder);
    clearCart();
    setCookingNotes("");
    removeAppliedCoupon();
    setActiveOrderId(newOrderId);
    try {
      localStorage.setItem("lebistro_active_order_id", newOrderId);
    } catch {}
    setSelectedTrackingOrderId(newOrderId);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    setIsOrderHistoryOpen(false);
    showToast(`Order #${newOrderId} placed successfully!`, "success");

    return newOrder;
  };

  const updateOrderStatus = (
    orderId: string,
    newStatus: OrderStatus,
    rejectionReason?: string,
    silent: boolean = false
  ) => {
    let targetOrder = orders.find((o) => o.id === orderId);

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === orderId) {
          targetOrder = order;
          const updated: Order = { ...order, status: newStatus };
          if (newStatus === "Rejected") {
            updated.rejectionReason = rejectionReason || "out of stock";
          }
          if (
            (newStatus === "Order Status" || newStatus === "Order Accepted" || newStatus === "Preparing") &&
            !order.acceptedTimestamp
          ) {
            updated.acceptedTimestamp = Date.now();
          }
          if (
            (newStatus === "In the Road" || newStatus === "Out for Delivery") &&
            !order.inRoadTimestamp
          ) {
            updated.inRoadTimestamp = Date.now();
          }
          if ((newStatus === "In the Road" || newStatus === "Out for Delivery") && !order.riderId) {
            updated.riderId = "rider-1";
          }
          return updated;
        }
        return order;
      })
    );

    orderService.updateOrderStatus(orderId, newStatus, rejectionReason);
    if (newStatus === "Delivered" || newStatus === "Rejected") {
      setActiveOrderId((prevId) => {
        if (prevId === orderId) {
          try {
            localStorage.removeItem("lebistro_active_order_id");
          } catch {}
          return null;
        }
        return prevId;
      });
    }

    if (targetOrder) {
      const cleanPhone = ((targetOrder as Order).customerPhone || "").replace(/\D/g, "");
      if (cleanPhone) {
        if (newStatus === "Order Accepted" || newStatus === "Preparing") {
          sendBrowserNotification(`🍳 Order #${(targetOrder as Order).id} Confirmed!`, {
            body: "Your order is confirmed and hot dishes are being prepared in the kitchen.",
          });
          fetch("/api/notifications/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: cleanPhone,
              orderId: (targetOrder as Order).id,
              type: "CONFIRMED_PREPARING",
            }),
          }).catch((e) => console.error("Notification alert for confirmed order failed:", e));
        } else if (newStatus === "Rejected") {
          sendBrowserNotification(`❌ Order #${(targetOrder as Order).id} Rejected`, {
            body: `Order rejected due to: ${rejectionReason || "out of stock"}`,
          });
          fetch("/api/notifications/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: cleanPhone,
              orderId: (targetOrder as Order).id,
              type: "REJECTED",
              rejectionReason: rejectionReason || "out of stock",
            }),
          }).catch((e) => console.error("Notification alert for rejected order failed:", e));
        }
      }
    }
  };

  const assignRider = (orderId: string, riderId: string, silent: boolean = false) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, riderId } : o))
    );
    orderService.assignRider(orderId, riderId);
  };

  const sendRiderWhatsApp = (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    // Implementation moved to UI context for toast notifications
    // This is a placeholder - actual implementation in original context
  };

  const retryWhatsApp = (orderId: string) => {
    sendRiderWhatsApp(orderId);
  };

  return (
    <OrdersRefContext.Provider value={ordersRef}>
      <OrderContext.Provider
        value={{
          orders,
          userOrders,
          placeOrder,
          updateOrderStatus,
          assignRider,
          sendRiderWhatsApp,
          retryWhatsApp,
          refreshOrders,
        }}
      >
        {children}
      </OrderContext.Provider>
    </OrdersRefContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error("useOrders must be used within an OrderProvider");
  }
  return context;
}
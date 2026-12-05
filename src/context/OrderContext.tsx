"use client";

import React, { createContext, useContext, useState, useEffect, useMemo } from "react";
import { Order, OrderStatus, Rider, OrderAddress } from "@/types";
import { INITIAL_ORDERS } from "@/data/mockData";
import { orderService, settingsService } from "@backend";
import { sendBrowserNotification } from "@/lib/pushNotifications";
import { useCart } from "./CartContext";
import { UserRefContext } from "./CartContext";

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
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

// Ref context for orders (to break circular dependency with UserProvider)
type OrdersRefValue = { current: Order[] };
export const OrdersRefContext = createContext<OrdersRefValue>({ current: [] });

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const { cart, cartSubtotal, packagingCharge, deliveryFee, grandTotal, deliveryType, cookingNotes, appliedCoupon, clearCart } = useCart();
  const userRef = React.useContext(UserRefContext);
  const user = userRef.current?.user;

  // Load orders from localStorage on mount
  useEffect(() => {
    const savedOrders = localStorage.getItem("lebistro_orders");
    if (savedOrders) {
      try {
        setOrders(JSON.parse(savedOrders));
      } catch {}
    }
  }, []);

  // Save orders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("lebistro_orders", JSON.stringify(orders));
    } catch {}
  }, [orders]);

  const ordersRef = React.useContext(OrdersRefContext);
  
  // Update ordersRef when orders change
  React.useEffect(() => {
    ordersRef.current = orders;
  }, [orders, ordersRef]);

  // Real-time subscriptions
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
        setOrders((prev) => {
          const prevOrder = prev.find((o) => o.id === updatedOrder.id);
          if (prevOrder && prevOrder.status !== updatedOrder.status) {
            const userPhoneClean = (user?.phone || "").replace(/\D/g, "");
            const orderPhoneClean = (updatedOrder.customerPhone || "").replace(/\D/g, "");
            if (userPhoneClean && orderPhoneClean && userPhoneClean === orderPhoneClean) {
              if (updatedOrder.status === "Order Accepted" || updatedOrder.status === "Preparing") {
                // Toast will be shown via UI context
              } else if (updatedOrder.status === "Rejected") {
                // Toast will be shown via UI context
              } else if (updatedOrder.status === "In the Road" || updatedOrder.status === "Out for Delivery") {
                // Toast will be shown via UI context
              }
            }
          }
          return prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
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
  }, [user?.phone]);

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
    // cookingNotes and appliedCoupon cleared via cart context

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
      // activeOrderId cleared via UI context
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
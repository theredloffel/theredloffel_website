"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { Category } from "@/types";

export interface ToastMessage {
  id: string;
  message: string;
  type: "success" | "info" | "warning";
}

interface UIContextType {
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setIsAuthOpen: (open: boolean) => void;
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  isOrderHistoryOpen: boolean;
  setIsOrderHistoryOpen: (open: boolean) => void;
  selectedTrackingOrderId: string | null;
  setSelectedTrackingOrderId: (id: string | null) => void;
  activeOrderId: string | null;
  setActiveOrderId: React.Dispatch<React.SetStateAction<string | null>>;
  isLocationModalOpen: boolean;
  setIsLocationModalOpen: (open: boolean) => void;
  isMapPickerOpen: boolean;
  setIsMapPickerOpen: (open: boolean) => void;
  openMapPicker: (callback?: (loc: { label: string; address: string; detail?: string; house?: string; street?: string; landmark?: string; lat?: number; lng?: number; accuracy?: number }) => void) => void;
  mapPickerCallback: ((loc: { label: string; address: string; detail?: string; house?: string; street?: string; landmark?: string; lat?: number; lng?: number; accuracy?: number }) => void) | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isVegOnly: boolean;
  setIsVegOnly: (value: boolean | ((prev: boolean) => boolean)) => void;
  toasts: ToastMessage[];
  showToast: (message: string, type?: "success" | "info" | "warning") => void;
}

const UIContext = createContext<UIContextType | undefined>(undefined);

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [selectedTrackingOrderId, setSelectedTrackingOrderId] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [mapPickerCallback, setMapPickerCallback] = useState<((loc: { label: string; address: string; detail?: string; house?: string; street?: string; landmark?: string; lat?: number; lng?: number; accuracy?: number }) => void) | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [isVegOnly, setIsVegOnly] = useState(false);

  // Restore activeOrderId from localStorage on mount if user is logged in
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("lebistro_user");
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed?.isLoggedIn && parsed?.phone) {
          const storedActiveOrderId = localStorage.getItem("lebistro_active_order_id");
          if (storedActiveOrderId) {
            setActiveOrderId(storedActiveOrderId);
          }
        }
      }
    } catch {}
  }, []);

  const openMapPicker = (callback?: (loc: { label: string; address: string; detail?: string; house?: string; street?: string; landmark?: string; lat?: number; lng?: number; accuracy?: number }) => void) => {
    setMapPickerCallback(() => callback || null);
    setIsMapPickerOpen(true);
  };

  const showToast = (message: string, type: "success" | "info" | "warning" = "success") => {
    const id = Date.now().toString() + Math.random().toString().slice(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Freeze background scrolling whenever any modal, drawer, or slide-over is open
  useEffect(() => {
    if (typeof window === "undefined") return;

    const isAnyModalOpen =
      isCartOpen ||
      isOrderHistoryOpen ||
      isCheckoutOpen ||
      isAuthOpen ||
      isLocationModalOpen ||
      isMapPickerOpen;

    if (isAnyModalOpen) {
      document.documentElement.classList.add("modal-open");
      document.body.classList.add("modal-open");
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.documentElement.classList.remove("modal-open");
        document.body.classList.remove("modal-open");
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
      };
    } else {
      document.documentElement.classList.remove("modal-open");
      document.body.classList.remove("modal-open");
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    }
  }, [
    isCartOpen,
    isOrderHistoryOpen,
    isCheckoutOpen,
    isAuthOpen,
    isLocationModalOpen,
    isMapPickerOpen,
  ]);

  return (
    <UIContext.Provider
      value={{
        isCartOpen,
        setIsCartOpen,
        isAuthOpen,
        setIsAuthOpen,
        isCheckoutOpen,
        setIsCheckoutOpen,
        isOrderHistoryOpen,
        setIsOrderHistoryOpen,
        selectedTrackingOrderId,
        setSelectedTrackingOrderId,
        activeOrderId,
        setActiveOrderId,
        isLocationModalOpen,
        setIsLocationModalOpen,
        isMapPickerOpen,
        setIsMapPickerOpen,
        openMapPicker,
        mapPickerCallback,
        searchQuery,
        setSearchQuery,
        isVegOnly,
        setIsVegOnly,
        toasts,
        showToast,
      }}
    >
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  const context = useContext(UIContext);
  if (!context) {
    throw new Error("useUI must be used within a UIProvider");
  }
  return context;
}
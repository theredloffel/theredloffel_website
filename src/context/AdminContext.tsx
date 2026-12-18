"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Rider, Coupon } from "@/types";
import { RIDERS } from "@/data/mockData";
import { settingsService } from "@backend";
import { useUI } from "./UIContext";
import { useCart } from "./CartContext";

interface AdminContextType {
  riders: Rider[];
  addRider: (rider: { name: string; phone: string; vehicle?: string }) => Rider;
  removeRider: (riderId: string) => void;
  isStoreOpen: boolean;
  setIsStoreOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  toggleStoreOpen: () => void;
  adminOrderSearch: string;
  setAdminOrderSearch: (query: string) => void;
  coupons: Coupon[];
  // Coupon management functions moved to CartContext
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useUI();
  const { settingsRevision } = useCart();

  const [riders, setRiders] = useState<Rider[]>(RIDERS);
  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [adminOrderSearch, setAdminOrderSearch] = useState("");

  const syncAdminSettingsFromBackend = useCallback(async () => {
    const { isStoreOpen: remoteStoreOpen, deliveryRiders: remoteRiders, error } =
      await settingsService.fetchSettings();
    if (error) return;
    if (remoteStoreOpen !== undefined) {
      setIsStoreOpen(remoteStoreOpen);
    }
    if (remoteRiders !== undefined) {
      setRiders(remoteRiders);
    }
  }, []);

  // Clear legacy localStorage keys on mount & fetch live store status/riders from Supabase
  useEffect(() => {
    try {
      localStorage.removeItem("lebistro_riders");
      localStorage.removeItem("lebistro_store_open");
    } catch {}

    syncAdminSettingsFromBackend();

    const handleFocus = () => {
      syncAdminSettingsFromBackend();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [syncAdminSettingsFromBackend]);

  // Re-fetch immediately when Supabase Realtime notifies settings changed
  useEffect(() => {
    if (settingsRevision > 0) {
      syncAdminSettingsFromBackend();
    }
  }, [settingsRevision, syncAdminSettingsFromBackend]);

  const toggleStoreOpen = () => {
    const next = !isStoreOpen;
    setIsStoreOpen(next);
    settingsService.updateStoreOpen(next).then(({ error }) => {
      if (error) syncAdminSettingsFromBackend();
    });
    showToast(
      next ? "Store is now OPEN for online orders!" : "Store is now CLOSED. Orders paused.",
      next ? "success" : "warning"
    );
  };

  const addRider = (newRider: { name: string; phone: string; vehicle?: string }): Rider => {
    const rawPhone = newRider.phone.trim();
    const cleanDigits = rawPhone.replace(/\D/g, "");
    const last10 = cleanDigits.slice(-10);
    const formattedPhone = `+91 ${last10}`;

    const rider: Rider = {
      id: `rider-${Date.now()}`,
      name: newRider.name.trim(),
      phone: formattedPhone,
      vehicle: (newRider.vehicle || "Motorcycle / Scooter").trim(),
      rating: 5.0,
      activeOrders: 0,
    };

    const filtered = riders.filter(
      (r) => r.phone.replace(/\D/g, "").slice(-10) !== last10
    );
    const updated = [...filtered, rider];
    setRiders(updated);
    settingsService.updateRiders(updated).then(({ error }) => {
      if (error) syncAdminSettingsFromBackend();
    });

    showToast(`Driver ${rider.name} verified & added to fleet!`, "success");
    return rider;
  };

  const removeRider = (riderId: string) => {
    const updated = riders.filter((r) => r.id !== riderId);
    setRiders(updated);
    settingsService.updateRiders(updated).then(({ error }) => {
      if (error) syncAdminSettingsFromBackend();
    });
    showToast("Driver removed from fleet", "info");
  };

  return (
    <AdminContext.Provider
      value={{
        riders,
        addRider,
        removeRider,
        isStoreOpen,
        setIsStoreOpen,
        toggleStoreOpen,
        adminOrderSearch,
        setAdminOrderSearch,
        coupons: [], // Coupons now in CartContext
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error("useAdmin must be used within an AdminProvider");
  }
  return context;
}
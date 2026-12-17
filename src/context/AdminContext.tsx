"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { Rider, Coupon } from "@/types";
import { RIDERS, INITIAL_COUPONS } from "@/data/mockData";
import { settingsService, couponService } from "@backend";
import { useUI } from "./UIContext";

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
  
  const [riders, setRiders] = useState<Rider[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("lebistro_riders");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return RIDERS;
  });

  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [adminOrderSearch, setAdminOrderSearch] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("lebistro_riders", JSON.stringify(riders));
    } catch {}
  }, [riders]);

  // Load store status on mount
  useEffect(() => {
    const storedStoreOpen = localStorage.getItem("lebistro_store_open");
    if (storedStoreOpen !== null) setIsStoreOpen(storedStoreOpen === "true");
  }, []);

  const toggleStoreOpen = () => {
    setIsStoreOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lebistro_store_open", String(next));
      } catch {}
      settingsService.updateStoreOpen(next);
      showToast(
        next ? "Store is now OPEN for online orders!" : "Store is now CLOSED. Orders paused.",
        next ? "success" : "warning"
      );
      return next;
    });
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

    setRiders((prev) => {
      const filtered = prev.filter(
        (r) => r.phone.replace(/\D/g, "").slice(-10) !== last10
      );
      const updated = [...filtered, rider];
      try {
        localStorage.setItem("lebistro_riders", JSON.stringify(updated));
      } catch {}
      settingsService.updateRiders(updated);
      return updated;
    });

    showToast(`Driver ${rider.name} verified & added to fleet!`, "success");
    return rider;
  };

  const removeRider = (riderId: string) => {
    setRiders((prev) => {
      const updated = prev.filter((r) => r.id !== riderId);
      try {
        localStorage.setItem("lebistro_riders", JSON.stringify(updated));
      } catch {}
      settingsService.updateRiders(updated);
      return updated;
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
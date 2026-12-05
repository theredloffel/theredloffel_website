"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { UserProfile, OrderAddress, SavedLocation, Order } from "@/types";
import { OrdersRefContext } from "./OrderContext";
import { UserRefContext } from "./CartContext";

interface UserContextType {
  user: UserProfile;
  loginWithPhone: (phone: string, name?: string) => void;
  logout: () => void;
  savedLocations: SavedLocation[];
  addSavedLocation: (location: {
    label: string;
    address: string;
    detail?: string;
    house?: string;
    street?: string;
    landmark?: string;
    lat?: number;
    lng?: number;
    accuracy?: number;
  }) => void;
  removeSavedLocation: (id: string) => void;
  locationLabel: string;
  setLocationLabel: (label: string) => void;
  locationAddress: string;
  setLocationAddress: (address: string) => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile>({
    name: "",
    phone: "",
    isLoggedIn: false,
  });
  const userRef = React.useContext(UserRefContext);
  const ordersRef = React.useContext(OrdersRefContext);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [locationLabel, setLocationLabel] = useState("");
  const [locationAddress, setLocationAddress] = useState("");

  // Initialize userRef on mount
  React.useEffect(() => {
    if (userRef) {
      userRef.current = { user: { phone: user.phone, isLoggedIn: user.isLoggedIn } };
    }
  }, []);

  // Load user from localStorage on mount
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("lebistro_user");
      let currentUserPhone = "";
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed.name === "Gourmet Member") {
          parsed.name = "";
          try {
            localStorage.setItem("lebistro_user", JSON.stringify(parsed));
          } catch {}
        }
        setUser(parsed);
        if (parsed.isLoggedIn && parsed.phone) {
          currentUserPhone = parsed.phone.replace(/\D/g, "");
        }
      }

      // Clear active order if not logged in
      if (!currentUserPhone) {
        try {
          localStorage.removeItem("lebistro_active_order_id");
          localStorage.removeItem("lebistro_cart");
        } catch {}
      }
    } catch {}
  }, []);

  // Load saved locations when user logs in
  useEffect(() => {
    if (user.isLoggedIn && user.phone) {
      const cleanPhone = user.phone.replace(/\D/g, "");
      const stored = localStorage.getItem(`lebistro_saved_locations_${cleanPhone}`);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setSavedLocations(parsed);
            if (parsed.length > 0 && !locationAddress) {
              setLocationLabel(parsed[0].label);
              setLocationAddress(parsed[0].address);
            }
          }
        } catch {}
      }
    } else {
      setSavedLocations([]);
      setLocationAddress("");
      setLocationLabel("");
    }
  }, [user.isLoggedIn, user.phone]);

  // Save locations
  useEffect(() => {
    if (user.isLoggedIn && user.phone) {
      const cleanPhone = user.phone.replace(/\D/g, "");
      try {
        localStorage.setItem(`lebistro_saved_locations_${cleanPhone}`, JSON.stringify(savedLocations));
      } catch {}
    }
  }, [savedLocations, user.isLoggedIn, user.phone]);

  // Save user
  useEffect(() => {
    try {
      localStorage.setItem("lebistro_user", JSON.stringify(user));
    } catch {}
  }, [user]);

  // Sync userRef with user state for CartProvider
  useEffect(() => {
    if (userRef) {
      userRef.current = { user: { phone: user.phone, isLoggedIn: user.isLoggedIn } };
    }
  }, [user, userRef]);

  const loginWithPhone = (phone: string, name?: string) => {
    const cleanPhone = phone.replace(/\D/g, "");

    let userLocations: SavedLocation[] = [];
    try {
      const storedLocs = localStorage.getItem(`lebistro_saved_locations_${cleanPhone}`);
      if (storedLocs) {
        userLocations = JSON.parse(storedLocs);
      }
    } catch {}

    const firstLoc = userLocations[0];
    const defaultAddr: OrderAddress | undefined = firstLoc
      ? {
          house: firstLoc.house || firstLoc.detail || "",
          street: firstLoc.street || firstLoc.address,
          landmark: firstLoc.landmark || "",
          lat: firstLoc.lat || 28.4744,
          lng: firstLoc.lng || 77.4917,
          accuracy: firstLoc.accuracy || 10,
        }
      : user.defaultAddress;

    const resolvedName =
      (name && name !== "Gourmet Member" ? name.trim() : "") ||
      (user.name && user.name !== "Gourmet Member" ? user.name.trim() : "");

    const loggedInUser: UserProfile = {
      name: resolvedName,
      phone: phone,
      isLoggedIn: true,
      defaultAddress: defaultAddr,
    };
    setUser(loggedInUser);

    if (userLocations.length > 0) {
      setSavedLocations(userLocations);
      setLocationLabel(userLocations[0].label);
      setLocationAddress(userLocations[0].address);
    }

    // Restore user's cart
    try {
      const savedUserCart = localStorage.getItem(`lebistro_cart_${cleanPhone}`);
      if (savedUserCart) {
        const parsed = JSON.parse(savedUserCart);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Cart will be restored via CartProvider effect
        }
      }
    } catch {}

    // Restore active order
    const orders = ordersRef.current;
    const userActive = orders.find((o) => {
      const cleanOPhone = o.customerPhone.replace(/\D/g, "");
      return (
        (cleanOPhone.endsWith(cleanPhone) || cleanPhone.endsWith(cleanOPhone)) &&
        o.status !== "Delivered" &&
        o.status !== "Rejected"
      );
    });

    if (userActive) {
      try {
        localStorage.setItem("lebistro_active_order_id", userActive.id);
      } catch {}
    } else {
      try {
        localStorage.removeItem("lebistro_active_order_id");
      } catch {}
    }
  };

  const logout = () => {
    if (user.phone) {
      const cleanPhone = user.phone.replace(/\D/g, "");
      if (cleanPhone) {
        try {
          localStorage.setItem(`lebistro_cart_${cleanPhone}`, JSON.stringify([]));
        } catch {}
      }
    }

    setUser({
      name: "",
      phone: "",
      isLoggedIn: false,
      defaultAddress: undefined,
    });

    // Cart cleared via CartProvider

    try {
      localStorage.removeItem("lebistro_user");
      localStorage.removeItem("lebistro_cart");
      localStorage.removeItem("lebistro_active_order_id");
    } catch {}
  };

  const addSavedLocation = ({
    label,
    address,
    detail,
    house,
    street,
    landmark,
    lat,
    lng,
    accuracy,
  }: {
    label: string;
    address: string;
    detail?: string;
    house?: string;
    street?: string;
    landmark?: string;
    lat?: number;
    lng?: number;
    accuracy?: number;
  }) => {
    const cleanLabel = (label.trim() || "OTHER").toUpperCase();
    const cleanAddress = address.trim();
    const cleanDetail = detail?.trim() || "";
    const cleanHouse = (house?.trim() || cleanDetail).trim();
    const cleanStreet = (street?.trim() || cleanAddress).trim();
    const cleanLandmark = landmark?.trim() || "";
    const cleanLat = lat ?? 28.4744;
    const cleanLng = lng ?? 77.4917;
    const cleanAccuracy = accuracy ?? 10;

    const newLoc: SavedLocation = {
      id: `loc-${Date.now()}`,
      label: cleanLabel,
      address: cleanAddress,
      detail: cleanDetail,
      house: cleanHouse,
      street: cleanStreet,
      landmark: cleanLandmark,
      lat: cleanLat,
      lng: cleanLng,
      accuracy: cleanAccuracy,
    };

    setSavedLocations((prev) => {
      const filtered = prev.filter(
        (l) => l.address.toLowerCase() !== cleanAddress.toLowerCase()
      );
      const updated = [newLoc, ...filtered];
      if (user.phone) {
        const cleanPhone = user.phone.replace(/\D/g, "");
        try {
          localStorage.setItem(`lebistro_saved_locations_${cleanPhone}`, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });

    setLocationLabel(cleanLabel);
    setLocationAddress(cleanAddress);

    setUser((prev) => {
      const updatedUser: UserProfile = {
        ...prev,
        defaultAddress: {
          house: cleanHouse,
          street: cleanStreet,
          landmark: cleanLandmark,
          lat: cleanLat,
          lng: cleanLng,
          accuracy: cleanAccuracy,
        },
      };
      return updatedUser;
    });
  };

  const removeSavedLocation = (id: string) => {
    setSavedLocations((prev) => prev.filter((l) => l.id !== id));
  };

  return (
    <UserContext.Provider
      value={{
        user,
        loginWithPhone,
        logout,
        savedLocations,
        addSavedLocation,
        removeSavedLocation,
        locationLabel,
        setLocationLabel,
        locationAddress,
        setLocationAddress,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
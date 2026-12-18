"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { MenuItem, Category } from "@/types";
import { INITIAL_MENU_ITEMS } from "@/data/mockData";
import { menuService } from "@backend";

interface MenuContextType {
  menuItems: MenuItem[];
  selectedCategory: Category;
  setSelectedCategory: (category: Category) => void;
  toggleAvailability: (itemId: string) => void;
  updateItemPrice: (itemId: string, newPrice: number) => void;
  updateItemDetails: (updatedItem: MenuItem) => void;
}

const MenuContext = createContext<MenuContextType | undefined>(undefined);

export function MenuProvider({ children }: { children: React.ReactNode }) {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(INITIAL_MENU_ITEMS);
  const [selectedCategory, setSelectedCategory] = useState<Category>("All");

  const syncMenuFromBackend = useCallback(async () => {
    const { items: remoteMenu, error } = await menuService.fetchMenuItems();
    if (error || remoteMenu.length === 0) return;
    const existingIds = new Set(remoteMenu.map((p) => p.id));
    const missing = INITIAL_MENU_ITEMS.filter((i) => !existingIds.has(i.id));
    setMenuItems(missing.length > 0 ? [...remoteMenu, ...missing] : remoteMenu);
  }, []);

  // Fetch live menu prices & availability from Supabase on mount, realtime updates, and window focus
  useEffect(() => {
    let isMounted = true;

    try {
      localStorage.removeItem("lebistro_menu");
    } catch {}

    const loadInitial = async () => {
      if (!isMounted) return;
      await syncMenuFromBackend();
    };
    loadInitial();

    const unsubMenu = menuService.subscribeToMenu({
      onChange: () => {
        if (isMounted) syncMenuFromBackend();
      },
    });

    const handleFocus = () => {
      if (isMounted) syncMenuFromBackend();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      isMounted = false;
      unsubMenu();
      window.removeEventListener("focus", handleFocus);
    };
  }, [syncMenuFromBackend]);

  const toggleAvailability = (itemId: string) => {
    setMenuItems((prev) => {
      const target = prev.find((item) => item.id === itemId);
      if (!target) return prev;

      const baseName = target.name.replace(/\s*\([^)]+\)/i, "").trim();
      const updatedState = !target.isAvailable;

      const matchingItems = prev.filter((item) => {
        const itemBase = item.name.replace(/\s*\([^)]+\)/i, "").trim();
        return item.id === itemId || (itemBase === baseName && item.category === target.category);
      });

      matchingItems.forEach((mItem) => {
        menuService.toggleAvailability(mItem.id, updatedState).then(({ error }) => {
          if (error) syncMenuFromBackend();
        });
      });

      const matchingIds = matchingItems.map((m) => m.id);
      return prev.map((item) =>
        matchingIds.includes(item.id) ? { ...item, isAvailable: updatedState } : item
      );
    });
  };

  const updateItemPrice = (itemId: string, newPrice: number) => {
    setMenuItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, price: newPrice } : item))
    );
    menuService.updateItemPrice(itemId, newPrice).then(({ error }) => {
      if (error) syncMenuFromBackend();
    });
  };

  const updateItemDetails = (updatedItem: MenuItem) => {
    setMenuItems((prev) => {
      const target = prev.find((item) => item.id === updatedItem.id);
      if (!target) return prev;

      const baseName = target.name.replace(/\s*\([^)]+\)/i, "").trim();
      const isMultiSize = Boolean(target.name.match(/\(([^)]+)\)/));

      if (isMultiSize) {
        const cleanUpdatedName = updatedItem.name.replace(/\s*\([^)]+\)/i, "").trim();
        const updated = prev.map((item) => {
          const itemBase = item.name.replace(/\s*\([^)]+\)/i, "").trim();
          if (itemBase === baseName && item.category === target.category) {
            const sizeSuffixMatch = item.name.match(/\(([^)]+)\)/);
            const sizeSuffix = sizeSuffixMatch ? ` (${sizeSuffixMatch[1]})` : "";
            const syncedItem: MenuItem = {
              ...item,
              name: `${cleanUpdatedName}${sizeSuffix}`,
              category: updatedItem.category,
              description: updatedItem.description,
              dietary: updatedItem.dietary,
              tag: updatedItem.tag,
              image: updatedItem.image,
              preparationTime: updatedItem.preparationTime,
              price: item.id === updatedItem.id ? updatedItem.price : item.price,
            };
            menuService.updateItemDetails(syncedItem).then(({ error }) => {
              if (error) syncMenuFromBackend();
            });
            return syncedItem;
          }
          return item;
        });

        return updated;
      }

      menuService.updateItemDetails(updatedItem).then(({ error }) => {
        if (error) syncMenuFromBackend();
      });
      return prev.map((item) => (item.id === updatedItem.id ? updatedItem : item));
    });
  };

  return (
    <MenuContext.Provider
      value={{
        menuItems,
        selectedCategory,
        setSelectedCategory,
        toggleAvailability,
        updateItemPrice,
        updateItemDetails,
      }}
    >
      {children}
    </MenuContext.Provider>
  );
}

export function useMenu() {
  const context = useContext(MenuContext);
  if (!context) {
    throw new Error("useMenu must be used within a MenuProvider");
  }
  return context;
}
"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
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

  // Load menu from localStorage on mount
  useEffect(() => {
    const savedMenu = localStorage.getItem("lebistro_menu");
    if (savedMenu && !savedMenu.includes("unsplash.com")) {
      try {
        const parsed: MenuItem[] = JSON.parse(savedMenu);
        const existingIds = new Set(parsed.map((p) => p.id));
        const missing = INITIAL_MENU_ITEMS.filter((i) => !existingIds.has(i.id));
        setMenuItems(missing.length > 0 ? [...parsed, ...missing] : parsed);
      } catch {
        setMenuItems(INITIAL_MENU_ITEMS);
      }
    } else if (savedMenu) {
      localStorage.removeItem("lebistro_menu");
    }
  }, []);

  // Save menu to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("lebistro_menu", JSON.stringify(menuItems));
    } catch {}
  }, [menuItems]);

  // Real-time subscription
  useEffect(() => {
    let isMounted = true;
    const unsubMenu = menuService.subscribeToMenu({
      onChange: async () => {
        const { items } = await menuService.fetchMenuItems();
        if (isMounted && items.length > 0) setMenuItems(items);
      },
    });
    return () => {
      isMounted = false;
      unsubMenu();
    };
  }, []);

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
        menuService.toggleAvailability(mItem.id, updatedState);
      });

      const matchingIds = matchingItems.map((m) => m.id);
      const updated = prev.map((item) =>
        matchingIds.includes(item.id) ? { ...item, isAvailable: updatedState } : item
      );

      try {
        localStorage.setItem("lebistro_menu", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const updateItemPrice = (itemId: string, newPrice: number) => {
    setMenuItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, price: newPrice } : item))
    );
    menuService.updateItemPrice(itemId, newPrice);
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
            menuService.updateItemDetails(syncedItem);
            return syncedItem;
          }
          return item;
        });

        try {
          localStorage.setItem("lebistro_menu", JSON.stringify(updated));
        } catch {}

        return updated;
      }

      menuService.updateItemDetails(updatedItem);
      const updated = prev.map((item) => (item.id === updatedItem.id ? updatedItem : item));
      try {
        localStorage.setItem("lebistro_menu", JSON.stringify(updated));
      } catch {}
      return updated;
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
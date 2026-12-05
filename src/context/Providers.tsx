"use client";

import React from "react";
import { CartProvider } from "./CartContext";
import { MenuProvider } from "./MenuContext";
import { OrderProvider } from "./OrderContext";
import { UserProvider } from "./UserContext";
import { UIProvider } from "./UIContext";
import { AdminProvider } from "./AdminContext";
import { UserRefContext } from "./CartContext";

export function KitchenProviders({ children }: { children: React.ReactNode }) {
  return (
    <MenuProvider>
      <UserRefContext.Provider value={{ current: { user: null } }}>
        <CartProvider>
          <UserProvider>
            <OrderProvider>
              <UIProvider>
                <AdminProvider>
                  {children}
                </AdminProvider>
              </UIProvider>
            </OrderProvider>
          </UserProvider>
        </CartProvider>
      </UserRefContext.Provider>
    </MenuProvider>
  );
}
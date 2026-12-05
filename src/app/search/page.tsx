import { Metadata } from "next";
import { Suspense } from "react";
import { getFilteredMenu, getMenuByCategory } from "@/lib/menu-server";
import { SearchPageClient } from "./SearchPageClient";

export const metadata: Metadata = {
  title: "Search & Discover | The Red Löffel",
  description: "Search and discover gourmet burgers, rice bowls, pasta, and more from The Red Löffel cloud kitchen.",
};

interface SearchPageProps {
  searchParams: Promise<{
    q?: string;
    cat?: string;
    veg?: string;
    tab?: string;
    filter?: string;
  }>;
}

async function SearchPageContent({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const searchQuery = params.q || "";
  const category = params.cat || "";
  const isVegOnly = params.veg === "true";
  const selectedTab = params.tab || "All";
  const filterTag = params.filter || "";

  // Fetch filtered menu from server
  const menuItems = await getFilteredMenu({
    search: searchQuery,
    category: category as any,
    isVegOnly,
    availableOnly: true,
  });

  // Get popular items by category
  const menuByCategory = await getMenuByCategory();
  
  let popularItems: any[] = [];
  if (selectedTab === "Rice") {
    popularItems = [...(menuByCategory["Fried Rice"] || []), ...(menuByCategory["Bowls"] || [])];
  } else if (selectedTab === "Pasta") {
    popularItems = menuByCategory["Pasta"] || [];
  } else if (selectedTab === "Burger") {
    popularItems = menuByCategory["Burgers"] || [];
  } else {
    popularItems = [
      ...(menuByCategory["Burgers"] || []),
      ...(menuByCategory["Pasta"] || []),
      ...(menuByCategory["Fried Rice"] || []),
      ...(menuByCategory["Bowls"] || []),
    ];
  }

  // Apply veg filter to popular items
  if (isVegOnly) {
    popularItems = popularItems.filter(item => item.dietary === "veg");
  }

  return (
    <SearchPageClient
      initialSearchQuery={searchQuery}
      initialCategory={category}
      initialIsVegOnly={isVegOnly}
      initialSelectedTab={selectedTab as any}
      initialFilterTag={filterTag}
      initialMenuItems={menuItems}
      initialPopularItems={popularItems}
    />
  );
}

export default function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-[#C2410C] border-t-transparent animate-spin" /></div>}>
      <SearchPageContent searchParams={searchParams} />
    </Suspense>
  );
}
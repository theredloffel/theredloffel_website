import { createClient } from "@supabase/supabase-js";
import { MenuItem, Category } from "@/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface MenuFilterParams {
  search?: string;
  category?: Category;
  isVegOnly?: boolean;
  availableOnly?: boolean;
}

export async function getFilteredMenu(params: MenuFilterParams = {}): Promise<MenuItem[]> {
  const { search, category, isVegOnly, availableOnly = true } = params;

  let query = supabase.from("menu_items").select("*");

  // Apply filters at database level
  if (availableOnly) {
    query = query.eq("is_available", true);
  }

  if (isVegOnly) {
    query = query.eq("dietary", "veg");
  }

  if (category && category !== "All" && category !== "Under ₹99" && category !== "Newly Launched") {
    query = query.eq("category", category);
  }

  // For search, we'll fetch all and filter in memory for complex text search
  // Could use Postgres full-text search for better performance
  const { data, error } = await query.order("category", { ascending: true }).order("price", { ascending: true });

  if (error) {
    console.error("Failed to fetch menu:", error);
    return [];
  }

  let items = (data || []).map(mapDbMenuItemToFrontend);

  // Client-side search filter (for complex multi-field search)
  if (search && search.trim()) {
    const q = search.toLowerCase().trim();
    items = items.filter((item) => 
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.tag?.toLowerCase().includes(q)
    );
  }

  // Category filter for "Under ₹99"
  if (category === "Under ₹99") {
    items = items.filter(item => item.price <= 99);
  }

  // Category filter for "Newly Launched" - items with "Newly Launched" tag
  if (category === "Newly Launched") {
    items = items.filter(item => item.tag === "Newly Launched");
  }

  return items;
}

export async function getMenuByCategory(): Promise<Record<Category, MenuItem[]>> {
  const { data, error } = await supabase
    .from("menu_items")
    .select("*")
    .eq("is_available", true)
    .order("category", { ascending: true })
    .order("price", { ascending: true });

  if (error) {
    console.error("Failed to fetch menu by category:", error);
    return {} as Record<Category, MenuItem[]>;
  }

  const items = (data || []).map(mapDbMenuItemToFrontend);
  
  const categories: Category[] = [
    "Burgers", "Parathas", "Chinese", "Fried Rice", "Pasta",
    "Maggi", "Fries", "Bowls", "Cold Coffee & Shakes", "Chai & Coffee"
  ];

  const grouped: Record<Category, MenuItem[]> = {} as Record<Category, MenuItem[]>;
  
  for (const cat of categories) {
    grouped[cat] = items.filter(item => item.category === cat);
  }

  return grouped;
}

function mapDbMenuItemToFrontend(dbItem: any): MenuItem {
  return {
    id: dbItem.id,
    name: dbItem.name,
    category: dbItem.category,
    price: dbItem.price,
    description: dbItem.description,
    dietary: dbItem.dietary,
    isAvailable: dbItem.is_available,
    image: dbItem.image,
    tag: dbItem.tag,
    calories: dbItem.calories,
    preparationTime: dbItem.preparation_time,
  };
}
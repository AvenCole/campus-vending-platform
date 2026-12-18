export type Role = "student" | "operator";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  balanceCents: number;
  createdAt?: string;
}

export interface DemoAccount {
  username: string;
  displayName: string;
  password: string;
}

export interface Meta {
  appName: string;
  demo: {
    student: DemoAccount;
    operator: DemoAccount;
    password: string;
  };
  categories: string[];
  feedbackTypes: { value: string; label: string }[];
  lowStockDefault: number;
  restockTarget: number;
  orderTtlMinutes: number;
  signupBalanceCents: number;
}

export interface Stats {
  buildings: number;
  machines: number;
  onlineMachines: number;
  products: number;
  stockUnits: number;
  inStockSkuCount: number;
  todayOrders: number;
  todayPickedUp: number;
  categoryCounts: Record<string, number>;
}

export interface MachineSummary {
  id: number;
  code: string;
  name: string;
  buildingId: number;
  buildingName: string;
  buildingArea?: string;
  location: string;
  status: "online" | "maintenance";
  note: string;
  lastRestockAt: string | null;
  skuCount: number;
  inStockSkuCount: number;
  totalUnits: number;
  lowCount: number;
  outCount: number;
  hasDiscount: boolean;
  categories: string[];
}

export interface Building {
  id: number;
  name: string;
  area: string;
  note: string;
  machineCount: number;
  onlineCount: number;
  inStockSkuCount: number;
  totalUnits: number;
  machines: MachineSummary[];
}

export interface MachineItem {
  productId: number;
  name: string;
  category: string;
  spec: string;
  emoji: string;
  description: string;
  priceCents: number;
  effectivePriceCents: number;
  discountPriceCents: number | null;
  discountLabel: string | null;
  quantity: number;
  lowThreshold: number;
  stockState: "ok" | "low" | "out";
  updatedAt: string | null;
}

export interface MachineDetail {
  machine: MachineSummary & {
    building: { id: number; name: string; area: string } | null;
  };
  building: { id: number; name: string; area: string } | null;
  items: MachineItem[];
  itemCount: number;
  categories: string[];
  stats: {
    skuCount: number;
    inStockSkuCount: number;
    totalUnits: number;
    lowCount: number;
    outCount: number;
  };
}

export interface OrderItem {
  productId: number;
  productName: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  emoji: string;
  spec: string;
}

export type OrderStatus = "pending" | "picked_up" | "cancelled" | "expired";

export interface Order {
  id: number;
  orderNo: string;
  pickupCode: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  expiresAt: string;
  pickedUpAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  machine: {
    id: number;
    code: string;
    name: string;
    location: string;
    status: string;
    buildingId: number;
    buildingName: string;
  } | null;
  building: { id: number; name: string; area: string } | null;
  user: { id: number; displayName: string } | null;
  items: OrderItem[];
}

export interface MyOrders {
  orders: Order[];
  balanceCents: number;
}

export interface Feedback {
  id: number;
  type: string;
  typeLabel: string;
  note: string;
  status: "open" | "resolved";
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: number | null;
  user: { id: number; displayName: string } | null;
  machine: {
    id: number;
    name: string;
    location: string;
    buildingId: number;
    buildingName: string;
  } | null;
  product: { id: number; name: string; emoji: string } | null;
}

export interface LowStockItem {
  machineId: number;
  machineName: string;
  buildingId: number;
  buildingName: string;
  productId: number;
  productName: string;
  emoji: string;
  category: string;
  quantity: number;
  lowThreshold: number;
  stockState: string;
  suggestedRestock: number;
}

export interface TopProduct {
  productId: number;
  name: string;
  emoji: string;
  quantity: number;
  revenueCents: number;
}

export interface RecentOrder {
  id: number;
  orderNo: string;
  pickupCode: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  pickedUpAt: string | null;
  machineName: string;
  buildingName: string;
  userName: string;
  itemCount: number;
  summary: string;
}

export interface OperatorOverview {
  generatedAt: string;
  todayRevenueCents: number;
  todayOrders: number;
  todayPicked: number;
  pendingCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  openFeedbackCount: number;
  machines: { total: number; online: number; maintenance: number };
  last7Days: { date: string; label: string; orders: number; revenueCents: number }[];
  topProducts: TopProduct[];
  lowStockList: LowStockItem[];
  openFeedbackList: Feedback[];
  recentOrders: RecentOrder[];
}

export interface InventoryItem {
  productId: number;
  name: string;
  category: string;
  spec: string;
  emoji: string;
  priceCents: number;
  effectivePriceCents: number;
  discountPriceCents: number | null;
  discountLabel: string | null;
  quantity: number;
  lowThreshold: number;
  stockState: string;
  low: boolean;
  out: boolean;
  updatedAt: string | null;
  suggestedRestock: number;
}

export interface RestockLog {
  id: number;
  machineId: number;
  machineName: string;
  productId: number;
  productName: string;
  emoji: string;
  quantity: number;
  operatorName: string;
  note: string;
  createdAt: string;
}

export interface OperatorInventory {
  machines: MachineSummary[];
  selectedMachineId: number;
  machine: MachineSummary | null;
  items: InventoryItem[];
  stats: { skuCount: number; lowCount: number; outCount: number; totalUnits: number };
  logs: RestockLog[];
  lowStockList: LowStockItem[];
  restockTarget: number;
}

export interface SearchResult {
  product: {
    id: number;
    name: string;
    category: string;
    spec: string;
    emoji: string;
    description: string;
    priceCents: number;
  };
  machines: {
    machineId: number;
    machineName: string;
    location: string;
    status: string;
    buildingId: number;
    buildingName: string;
    quantity: number;
    priceCents: number;
    effectivePriceCents: number;
  }[];
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
}

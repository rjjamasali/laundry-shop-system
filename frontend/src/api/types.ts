export type Role = "admin" | "staff" | "customer";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: Role;
  phone: string;
  is_active: boolean;
  date_joined: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  created_at: string;
}

export interface Service {
  id: number;
  name: string;
  price: string;
  description: string | null;
}

export type OrderStatus = "Received" | "Processing" | "Ready" | "Claimed";
export type PaymentStatus = "Unpaid" | "Partial" | "Paid";

export interface Order {
  id: number;
  order_number: string;
  customer: number;
  customer_name: string;
  customer_phone: string;
  service: number | null;
  service_name: string | null;
  weight_kg: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  status: OrderStatus;
  status_display: string;
  payment_status: PaymentStatus;
  payment_status_display: string;
  is_ready_for_pickup: boolean;
  created_at: string;
  updated_at: string;
}

export interface DashboardOrder {
  id: number;
  order_number: string;
  customer_name: string;
  service: number | null;
  service_name: string | null;
  weight_kg: string;
  status: OrderStatus;
  status_display: string;
  payment_status: PaymentStatus;
  payment_status_display: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  created_at: string;
}

export interface OrderStatusHistory {
  id: number;
  from_status: string;
  from_status_display: string;
  to_status: OrderStatus;
  to_status_display: string;
  changed_by: number | null;
  changed_by_name: string | null;
  note: string;
  created_at: string;
}

export interface TrackingTimelineEntry {
  from_status: string;
  from_status_display: string;
  to_status: OrderStatus;
  to_status_display: string;
  note: string;
  created_at: string;
}

export interface TrackingResult {
  order_number: string;
  customer_name: string;
  service: number | null;
  service_name: string | null;
  weight_kg: string;
  status: OrderStatus;
  status_display: string;
  payment_status: PaymentStatus;
  payment_status_display: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  is_ready_for_pickup: boolean;
  created_at: string;
  timeline: TrackingTimelineEntry[];
}

export interface Payment {
  id: number;
  order: number;
  order_number: string;
  amount: string;
  method: string;
  method_display: string;
  status: "completed" | "voided";
  status_display: string;
  reference: string;
  notes: string;
  paid_at: string;
  received_by: number | null;
  received_by_name: string | null;
  voided_at: string | null;
  voided_by: number | null;
  voided_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: number;
  customer: number;
  customer_name: string;
  order: number | null;
  order_number: string | null;
  recipient: number | null;
  type: string;
  type_display: string;
  channel: string;
  channel_display: string;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface DashboardSummary {
  total_customers: number;
  total_services: number;
  total_orders: number;
  active_orders: number;
  orders_by_status: Record<OrderStatus, number>;
  ready_for_pickup: number;
  unpaid_orders: number;
  partial_orders: number;
  paid_orders: number;
  today_orders: number;
  today_revenue: string;
  total_revenue: string;
  recent_orders: DashboardOrder[];
}

export interface RevenuePoint {
  period: string;
  total: string;
  count: number;
}

export interface RevenueResponse {
  period_type: "daily" | "weekly" | "monthly";
  start_date: string;
  results: RevenuePoint[];
}

export interface SalesReport {
  start_date: string;
  end_date: string;
  total_revenue: string;
  total_payments: number;
  total_orders: number;
  results: { date: string; revenue: string; payments: number }[];
}

export interface LaundriesReport {
  start_date: string;
  end_date: string;
  total_orders: number;
  by_status: Record<OrderStatus, number>;
  by_service: { service: string; orders: number; weight_kg: string; revenue: string }[];
}

export interface PaymentsReport {
  start_date: string;
  end_date: string;
  grand_total: string;
  results: { method: string; method_display: string; total: string; count: number }[];
}

export interface CustomersReport {
  start_date: string;
  end_date: string;
  results: {
    customer_id: number;
    customer_name: string;
    phone: string;
    total_spent: string;
    orders: number;
  }[];
}

export interface ServicesReport {
  start_date: string;
  end_date: string;
  results: {
    service_id: number;
    service: string;
    orders: number;
    weight_kg: string;
    revenue: string;
  }[];
}

export interface AuthResponse {
  success: boolean;
  message: string;
  token: string;
  user: User;
}

export interface StatusChangeResponse {
  success: boolean;
  message: string;
  order: Order;
  history: OrderStatusHistory;
}

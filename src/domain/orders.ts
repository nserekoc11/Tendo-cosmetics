import type { OrderStatus } from '../types/commerce';

const transitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function allowedOrderTransitions(status: OrderStatus): OrderStatus[] {
  return transitions[status];
}

export function canTransitionOrder(status: OrderStatus, next: OrderStatus): boolean {
  return transitions[status].includes(next);
}

export function orderStatusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    preparing: 'Preparing',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  return labels[status];
}

export function paymentStatusLabel(status: 'pending' | 'unpaid' | 'paid'): string {
  const labels = { pending: 'Payment pending', unpaid: 'Unpaid', paid: 'Paid' };
  return labels[status];
}

export function paymentMethodLabel(method: 'cash_on_delivery' | 'mobile_money'): string {
  return method === 'cash_on_delivery' ? 'Cash on Delivery' : 'Mobile Money';
}

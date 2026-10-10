// web/src/lib/types.ts
// Kiểu dữ liệu khớp với response của Express API (server/utils/serializers.js)

export interface ProductImage {
  id?: number;
  url: string;
  altText?: string | null;
  position?: number;
}

export interface ProductVariant {
  id: number;
  size: string;
  stock: number;
  sku?: string | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  imageUrl?: string | null;
}

export interface Product {
  id: number;
  title: string;
  handle: string;
  description?: string | null;
  price: number | string;
  compareAtPrice?: number | string | null;
  material?: string | null;
  gender?: string | null;
  rating?: number | string | null;
  reviewCount?: number | null;
  isFeatured?: boolean;
  isNew?: boolean;
  isActive?: boolean;
  isOnSale?: boolean;
  discountPercent?: number | null;
  category?: Category | string | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface FilterFacet {
  value: string;
  count: number;
}

export interface FilterOptions {
  genders: FilterFacet[];
  materials: FilterFacet[];
  hues: FilterFacet[];
  priceRange: { min: number; max: number };
}

export interface Address {
  name?: string;
  phone?: string;
  street?: string;
  ward?: string;
  district?: string;
  city?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: "customer" | "admin";
  address?: Address | null;
  createdAt?: string;
}

/** Item trong giỏ hàng guest (localStorage) */
export interface LocalCartItem {
  productId: number;
  size: string;
  quantity: number;
  handle: string | null;
  title: string;
  image: string;
  /** null cho tới khi refreshLocalPrices() lấy giá mới từ API */
  price: number | null;
  stock: number | null;
  unavailable: boolean;
}

/** Item trong giỏ hàng khi đã đăng nhập (trả từ GET /api/cart) */
export interface DbCartItem {
  cartItemId: number;
  productId: number;
  size: string;
  quantity: number;
  stock: number | null;
  available: boolean;
  lineTotal: number;
  product: {
    title: string;
    handle: string;
    price: number | string;
    isActive: boolean;
    images?: ProductImage[];
  };
}

export type CartItem = LocalCartItem | DbCartItem;

export function isDbCartItem(item: CartItem): item is DbCartItem {
  return "product" in item && !!item.product;
}

export interface AppliedCoupon {
  code: string;
  type: "percent" | "fixed";
  value: number;
  discount: number;
  minOrderAmount: number;
  maxDiscount: number | null;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipping"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "cod" | "bank_transfer";

export interface OrderItem {
  id: number;
  productId?: number;
  productTitle: string;
  productImage: string;
  handle?: string | null;
  size: string;
  quantity: number;
  price: number | string;
  lineTotal: number | string;
}

export interface Order {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  subtotal: number | string;
  shippingFee: number | string;
  discount: number | string;
  total: number | string;
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
  shippingAddress: Address | string;
  note?: string | null;
  itemCount?: number;
  items: OrderItem[];
  createdAt: string;
}

/** Payload gửi lên POST /api/orders và /api/orders/guest */
export interface OrderPayload {
  shippingAddress: Address;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  note?: string;
  items?: Array<{ productId: number; size: string; quantity: number }>;
  contact?: { name: string; email: string; phone: string };
}

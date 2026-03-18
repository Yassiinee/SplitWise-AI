export interface ReceiptItem {
  id: string;
  name: string;
  price: number;
  assignedTo: string[]; // User names
}

export interface ReceiptData {
  items: ReceiptItem[];
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
}

export interface UserTotal {
  name: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

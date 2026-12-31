export interface CartLine {
  price: number;
  quantity: number;
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.price * line.quantity, 0);
}

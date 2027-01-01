import {
  ArrowLeftRight, Baby, Banknote, BookOpen, Briefcase, Bus, Car, ChartLine, Coffee, CreditCard, Dumbbell, Ellipsis, Gift, GraduationCap,
  HandCoins, HeartPulse, House, Landmark, type LucideIcon, Package, PawPrint, PiggyBank, Plane, Receipt, Repeat, Scale, Shield,
  ShoppingBag, Smartphone, Ticket, TrendingUp, Undo2, Utensils, WalletCards, Wrench,
} from "lucide-react";
import type { AccountKind, Tx } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { useLedger } from "./store";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, coffee: Coffee, bus: Bus, car: Car, house: House, smartphone: Smartphone, repeat: Repeat,
  "shopping-bag": ShoppingBag, package: Package, "heart-pulse": HeartPulse, dumbbell: Dumbbell, ticket: Ticket, plane: Plane,
  "graduation-cap": GraduationCap, "book-open": BookOpen, gift: Gift, shield: Shield, receipt: Receipt, baby: Baby,
  "paw-print": PawPrint, wrench: Wrench, briefcase: Briefcase, "hand-coins": HandCoins, "trending-up": TrendingUp,
  "undo-2": Undo2, ellipsis: Ellipsis,
};

export const ACCOUNT_KINDS: Record<AccountKind, { label: string; icon: LucideIcon; group: string }> = {
  bank: { label: "입출금 통장", icon: Landmark, group: "통장과 현금" },
  cash: { label: "현금", icon: Banknote, group: "통장과 현금" },
  savings: { label: "예금·적금", icon: PiggyBank, group: "저축과 투자" },
  invest: { label: "투자", icon: ChartLine, group: "저축과 투자" },
  property: { label: "부동산·기타", icon: House, group: "부동산과 기타 자산" },
  credit: { label: "신용카드", icon: CreditCard, group: "카드" },
  debit: { label: "체크카드", icon: WalletCards, group: "카드" },
  loan: { label: "대출", icon: HandCoins, group: "대출" },
};

export function CategoryIcon({ id, className }: { id: string | null; className?: string }) {
  const { categories } = useLedger();
  const Icon = CATEGORY_ICONS[(id && categories.get(id)?.icon) || "ellipsis"] ?? Ellipsis;
  return <Icon className={cn("size-4 shrink-0", className)} />;
}

export function TxIcon({ tx, className }: { tx: Pick<Tx, "type" | "categoryId">; className?: string }) {
  if (tx.type === "transfer") return <ArrowLeftRight className={cn("size-4 shrink-0", className)} />;
  if (tx.type === "adjust") return <Scale className={cn("size-4 shrink-0", className)} />;
  return <CategoryIcon id={tx.categoryId} className={className} />;
}

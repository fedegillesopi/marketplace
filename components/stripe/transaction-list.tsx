import { getUserTransactions } from "@/lib/db/queries";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TransactionWithDetails } from "@/lib/db/types";

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, "default" | "secondary" | "destructive"> = {
    succeeded: "default",
    pending: "secondary",
    failed: "destructive",
    refunded: "destructive",
  };

  return <Badge variant={variants[status] || "secondary"}>{status}</Badge>;
}

export async function TransactionList({ userId }: { userId: string }) {
  const [bought, sold] = await Promise.all([
    getUserTransactions(userId, "buyer"),
    getUserTransactions(userId, "seller"),
  ]);

  const all = [...bought, ...sold].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  if (all.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-8 text-center">
        No transactions yet.
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead>Fee</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Date</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {all.map((tx: TransactionWithDetails) => (
          <TableRow key={tx.id}>
            <TableCell className="font-medium">
              {tx.listing?.title || "—"}
            </TableCell>
            <TableCell>
              {tx.currency} {tx.amount.toFixed(2)}
            </TableCell>
            <TableCell>
              {tx.currency} {tx.platform_fee.toFixed(2)}
            </TableCell>
            <TableCell>
              <Badge variant={tx.buyer_id === userId ? "outline" : "secondary"}>
                {tx.buyer_id === userId ? "Buyer" : "Seller"}
              </Badge>
            </TableCell>
            <TableCell>
              <StatusBadge status={tx.status} />
            </TableCell>
            <TableCell>
              {new Date(tx.created_at).toLocaleDateString()}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

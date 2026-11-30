import { AppLayout } from "@/components/layout/AppLayout";
import { CartoesList } from "@/features/cartoes/components/cartoes-list";

export default function CartoesPage() {
  return (
    <AppLayout>
      <div className="animate-fade-in">
        <CartoesList />
      </div>
    </AppLayout>
  );
}

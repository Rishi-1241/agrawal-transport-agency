import NewRack from '@/components/RackForm';
import RackTabs from '@/components/RackTabs';
import { currentCompany } from '@/lib/queries';
import { DEFAULT_PRODUCTS } from '@/lib/config';
export default async function NewRackPage() {
 const { code } = await currentCompany();
 return <><h2>Rack Management</h2><RackTabs active="new" /><NewRack key={code} defaults={DEFAULT_PRODUCTS[code] ?? []} /></>;
}

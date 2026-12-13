import { currentCompany } from '@/lib/queries';
import { sectionCodes } from '@/lib/section';
import DispatchForm from '@/components/DispatchForm';
// P/G Godown Data Entry: no rack, no truck chit. Saving creates the billty directly (its own LR number series).
export default async function GodownEntry() {
 const { id, code } = await currentCompany(); const codes = await sectionCodes(id);
 return <><h2>P/G Godown Entry{codes.GODOWN ? ` · ${codes.GODOWN}` : ''}</h2>
 <DispatchForm key={code} code={code} racks={[]} section="GODOWN" /></>;
}

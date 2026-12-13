import BuiltyList from '@/components/BuiltyList';
import type { SP } from '@/lib/queries';
// One Billty page for both sections: switch between Rake and P/G Godown with ?section=GODOWN
export default async function Builties({ searchParams }: { searchParams: Promise<SP> }) { return <BuiltyList sp={await searchParams} />; }

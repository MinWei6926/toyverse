import { AdminShell } from "../../components/admin-shell";
import { WorkflowConsole } from "../../components/workflow-console";
export default function Page() { return <AdminShell active="/inventory"><WorkflowConsole kind="inventory" /></AdminShell>; }

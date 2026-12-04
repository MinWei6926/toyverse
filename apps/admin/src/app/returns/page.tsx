import { AdminShell } from "../../components/admin-shell";
import { WorkflowConsole } from "../../components/workflow-console";
export default function Page() { return <AdminShell active="/returns"><WorkflowConsole kind="returns" /></AdminShell>; }

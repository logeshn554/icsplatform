export type Channel = "Voice" | "Chat" | "Email" | "Portal";

export type Intent =
  | "pricing"
  | "subscription"
  | "troubleshooting"
  | "warranty"
  | "order_status"
  | "account_issue"
  | "service_request"
  | "billing"
  | "handoff";

export interface Message {
  id: string;
  role: "assistant" | "customer" | "system";
  channel: Channel;
  content: string;
  timestamp: string;
  status?: string;
}

export interface KnowledgeArticle {
  title: string;
  category: string;
  summary: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  company: string;
  tier: string;
  region: string;
  priority: string;
  preferredChannel: Channel;
  primaryNeed: string;
  openCase: string;
  accountState: string;
  policyNote: string;
  seedPrompt: string;
  seedConversation: Message[];
}

export interface AnalysisResult {
  intent: Intent;
  intentLabel: string;
  routeLabel: string;
  statusLabel: string;
  confidence: number;
  needsHuman: boolean;
  missingFields: string[];
  knowledgeArticles: KnowledgeArticle[];
  response: string;
  nextAction: string;
  nextPrompt?: string;
  completedAction?: string;
}

export const channels: Channel[] = ["Voice", "Chat", "Email", "Portal"];

export const quickPrompts = [
  "What is included in the Pro plan?",
  "My order has been delayed for 4 days.",
  "Can you help me reset a locked account?",
  "I need to transfer this to a human agent.",
];

export const knowledgeBase: KnowledgeArticle[] = [
  {
    title: "Plan comparison and pricing rules",
    category: "Pricing",
    summary: "Explains seat-based pricing, annual discounts, and when to offer a sales-assisted quote.",
  },
  {
    title: "Order tracking and shipment exceptions",
    category: "Order status",
    summary: "Shows how to confirm carrier updates, delayed delivery thresholds, and next steps for lost parcels.",
  },
  {
    title: "Warranty, replacement, and return eligibility",
    category: "Warranty",
    summary: "Describes verification steps, coverage limits, and the evidence needed before replacement approval.",
  },
  {
    title: "Subscription changes and account lifecycle",
    category: "Subscription",
    summary: "Guidance for upgrades, downgrades, renewals, cancellations, and billing handoff rules.",
  },
  {
    title: "Troubleshooting and account access recovery",
    category: "Support",
    summary: "Common fixes for login failures, password resets, MFA issues, and degraded service diagnostics.",
  },
];

const requiredSlots: Record<Intent, string[]> = {
  pricing: ["product or plan"],
  subscription: ["account or subscription id"],
  troubleshooting: ["device or app version"],
  warranty: ["order number"],
  order_status: ["order number"],
  account_issue: ["email or account id"],
  service_request: ["service location or asset id"],
  billing: ["invoice or payment reference"],
  handoff: [],
};

const intentRules: Array<{ intent: Intent; keywords: string[] }> = [
  { intent: "pricing", keywords: ["price", "pricing", "cost", "quote", "plan"] },
  { intent: "subscription", keywords: ["subscribe", "subscription", "upgrade", "downgrade", "renew", "cancel"] },
  { intent: "troubleshooting", keywords: ["error", "issue", "bug", "fail", "not working", "troubleshoot"] },
  { intent: "warranty", keywords: ["warranty", "replacement", "return", "defect", "broken"] },
  { intent: "order_status", keywords: ["order", "shipment", "tracking", "delivery", "delayed"] },
  { intent: "account_issue", keywords: ["account", "login", "signin", "password", "mfa", "locked"] },
  { intent: "service_request", keywords: ["service request", "repair", "installation", "site visit", "maintenance"] },
  { intent: "billing", keywords: ["bill", "invoice", "charge", "refund", "payment", "receipt"] },
  { intent: "handoff", keywords: ["human", "agent", "representative", "supervisor"] },
];

const sensitiveKeywords = [
  "chargeback",
  "lawsuit",
  "legal",
  "breach",
  "complaint",
  "fraud",
  "identity verification",
  "data deletion",
  "delete my data",
  "cancel all accounts",
];

function titleize(value: string) {
  return value
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function classifyIntent(input: string): Intent {
  const hit = intentRules.find(({ keywords }) => keywords.some((keyword) => input.includes(keyword)));
  return hit?.intent ?? "service_request";
}

function hasSensitiveRequest(input: string) {
  return sensitiveKeywords.some((keyword) => input.includes(keyword));
}

function getKnowledgeArticles(intent: Intent) {
  return knowledgeBase.filter((article) => article.category.toLowerCase().includes(intent.replace("_", " ")));
}

function inferMissingFields(intent: Intent, input: string, customer: CustomerProfile) {
  const slots = requiredSlots[intent];
  return slots.filter((slot) => {
    const normalized = slot.toLowerCase();
    if (normalized.includes("account") && (input.includes("account") || customer.openCase.length > 0)) {
      return false;
    }
    if (normalized.includes("order") && /\b\d{4,}\b/.test(input)) {
      return false;
    }
    if (normalized.includes("email") && input.includes("@")) {
      return false;
    }
    if (normalized.includes("subscription") && (input.includes("plan") || input.includes("renew"))) {
      return false;
    }
    if (normalized.includes("product") && (input.includes("pro") || input.includes("enterprise") || input.includes("starter"))) {
      return false;
    }
    if (normalized.includes("device") && (input.includes("ios") || input.includes("android") || input.includes("windows") || input.includes("mac"))) {
      return false;
    }
    return true;
  });
}

function buildIntentLabel(intent: Intent) {
  return titleize(intent.replace(/_/g, " "));
}

function buildResponse(intent: Intent, customer: CustomerProfile, input: string, missingFields: string[]) {
  if (intent === "handoff") {
    return "I am transferring this case to a human specialist now. The full conversation context, customer profile, and action history will follow automatically.";
  }

  if (missingFields.length > 0) {
    return `I can help, but I need ${missingFields[0]} to continue. Once you share that detail, I will either complete the request or route it to the right team.`;
  }

  switch (intent) {
    case "pricing":
      return "The Pro plan includes priority support, workflow automation, and analytics. I can also prepare a sales-assisted quote if you want an exact breakdown.";
    case "subscription":
      if (input.includes("cancel")) {
        return "Cancellation requests require a human review because they can affect billing, retention, and contract terms. I am packaging this for a specialist now.";
      }
      return `I have updated ${customer.company}'s subscription context and queued the account action. The assistant can confirm the change once the billing system responds.`;
    case "troubleshooting":
      return "I have identified the issue as a support case. Suggested first steps are to refresh the session, verify service status, and confirm the app version before escalating logs if needed.";
    case "warranty":
      return "The request appears eligible for a warranty review. I have gathered the order context and will prepare the replacement checklist for the service team.";
    case "order_status":
      return `The latest fulfillment state for this account is in transit. The system will monitor carrier updates and alert the customer if the delivery window changes.`;
    case "account_issue":
      return "I have opened the account-access recovery path. If the user confirms the registered email, I can trigger a reset flow or transfer to identity verification.";
    case "service_request":
      return "The service request has been captured and routed to scheduling. The assistant will gather any remaining site or asset details before assignment.";
    case "billing":
      return "Billing questions with a clear reference can usually be resolved from the knowledge base, but disputes, refunds, and chargebacks are sent to a billing specialist.";
    default:
      return "I am ready to continue once the customer provides the missing detail or the case is accepted by a human agent.";
  }
}

function buildNextAction(intent: Intent, needsHuman: boolean, missingFields: string[], customer: CustomerProfile) {
  if (needsHuman) {
    return `Escalate to a human agent with the customer summary, policy note, and conversation transcript for ${customer.name}.`;
  }

  if (missingFields.length > 0) {
    return `Ask for ${missingFields[0]} and keep the conversation on the current topic until the slot is filled.`;
  }

  switch (intent) {
    case "pricing":
      return "Send the customer a plan comparison and offer a sales-assisted quote if they need contract pricing.";
    case "subscription":
      return "Update the subscription record and confirm the effective date after the system change is acknowledged.";
    case "troubleshooting":
      return "Guide the customer through the first fix, then collect diagnostics if the issue persists.";
    case "warranty":
      return "Verify warranty eligibility and create the replacement workflow.";
    case "order_status":
      return "Pull the latest tracking event and notify the customer if the delivery estimate changes.";
    case "account_issue":
      return "Start the account recovery flow and verify identity only if the issue persists.";
    case "service_request":
      return "Create the service order and route it to scheduling.";
    case "billing":
      return "Resolve the billing issue or package a billing specialist handoff with the invoice reference.";
    default:
      return "Continue the conversation with the next best question or route the case to a specialist.";
  }
}

export function analyzeRequest(
  input: string,
  customer: CustomerProfile,
  conversation: Message[],
  channel: Channel,
): AnalysisResult {
  const normalized = input.toLowerCase();
  const intent = classifyIntent(normalized);
  const needsHuman = hasSensitiveRequest(normalized) || (intent === "handoff" && !normalized.includes("status"));
  const missingFields = needsHuman ? [] : inferMissingFields(intent, normalized, customer);
  const confidence = clamp(0.56 + normalized.split(/\s+/).length * 0.015 - missingFields.length * 0.07, 0.42, 0.98);
  const knowledgeArticles = getKnowledgeArticles(intent).slice(0, 3);
  const intentLabel = buildIntentLabel(intent);
  const statusLabel = needsHuman ? "Escalated" : missingFields.length > 0 ? "Waiting on input" : "Resolved";
  const routeLabel = needsHuman ? "Human handoff" : missingFields.length > 0 ? "Slot filling" : "Automated resolution";
  const completedAction = needsHuman || missingFields.length > 0 ? undefined : `${intentLabel} completed for ${customer.name} via ${channel}.`;
  const nextAction = buildNextAction(intent, needsHuman, missingFields, customer);
  const response = buildResponse(intent, customer, normalized, missingFields);

  return {
    intent,
    intentLabel,
    routeLabel,
    statusLabel,
    confidence,
    needsHuman,
    missingFields,
    knowledgeArticles,
    response,
    nextAction,
    nextPrompt:
      missingFields.length > 0
        ? `Please share the ${missingFields[0]}.`
        : needsHuman
          ? "A human specialist is taking over this conversation."
          : undefined,
    completedAction,
  };
}

const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function createSeedConversation(customer: CustomerProfile, firstMessage: string): Message[] {
  return [
    {
      id: `${customer.id}-1`,
      role: "customer",
      channel: customer.preferredChannel,
      content: firstMessage,
      timestamp: now(),
    },
    {
      id: `${customer.id}-2`,
      role: "assistant",
      channel: customer.preferredChannel,
      content: "Hello, I am reviewing the request and will keep the same context if you switch between text or voice.",
      timestamp: now(),
      status: "Context active",
    },
  ];
}

export const demoCustomers: CustomerProfile[] = [
  {
    id: "northwind",
    name: "Maya Patel",
    company: "Northwind Labs",
    tier: "Enterprise",
    region: "North America",
    priority: "High priority",
    preferredChannel: "Chat",
    primaryNeed: "Subscription upgrade and pricing clarification",
    openCase: "CS-2410",
    accountState: "Active with renewal next month",
    policyNote: "Upgrade requests may be automated; cancellations require review.",
    seedPrompt: "What is included in the Pro plan and can my team upgrade this week?",
    seedConversation: createSeedConversation(
      {
        id: "northwind",
        name: "Maya Patel",
        company: "Northwind Labs",
        tier: "Enterprise",
        region: "North America",
        priority: "High priority",
        preferredChannel: "Chat",
        primaryNeed: "Subscription upgrade and pricing clarification",
        openCase: "CS-2410",
        accountState: "Active with renewal next month",
        policyNote: "Upgrade requests may be automated; cancellations require review.",
        seedPrompt: "What is included in the Pro plan and can my team upgrade this week?",
        seedConversation: [],
      },
      "What is included in the Pro plan and can my team upgrade this week?",
    ),
  },
  {
    id: "contoso",
    name: "Jordan Lee",
    company: "Contoso Retail",
    tier: "Business",
    region: "Europe",
    priority: "Medium priority",
    preferredChannel: "Voice",
    primaryNeed: "Order delay and delivery tracking",
    openCase: "ORD-8819",
    accountState: "Fulfillment ticket waiting on carrier update",
    policyNote: "Order tracking can be automated when a valid order number is present.",
    seedPrompt: "My order is late and I need an update on the delivery status.",
    seedConversation: createSeedConversation(
      {
        id: "contoso",
        name: "Jordan Lee",
        company: "Contoso Retail",
        tier: "Business",
        region: "Europe",
        priority: "Medium priority",
        preferredChannel: "Voice",
        primaryNeed: "Order delay and delivery tracking",
        openCase: "ORD-8819",
        accountState: "Fulfillment ticket waiting on carrier update",
        policyNote: "Order tracking can be automated when a valid order number is present.",
        seedPrompt: "My order is late and I need an update on the delivery status.",
        seedConversation: [],
      },
      "My order is late and I need an update on the delivery status.",
    ),
  },
  {
    id: "fabrikam",
    name: "Alicia Gomez",
    company: "Fabrikam Health",
    tier: "Premium",
    region: "APAC",
    priority: "Critical priority",
    preferredChannel: "Portal",
    primaryNeed: "Account lock and sensitive access issue",
    openCase: "ACC-5521",
    accountState: "MFA challenge failed three times",
    policyNote: "Identity and access cases should be escalated if recovery is not immediate.",
    seedPrompt: "My account is locked and I need someone to verify access.",
    seedConversation: createSeedConversation(
      {
        id: "fabrikam",
        name: "Alicia Gomez",
        company: "Fabrikam Health",
        tier: "Premium",
        region: "APAC",
        priority: "Critical priority",
        preferredChannel: "Portal",
        primaryNeed: "Account lock and sensitive access issue",
        openCase: "ACC-5521",
        accountState: "MFA challenge failed three times",
        policyNote: "Identity and access cases should be escalated if recovery is not immediate.",
        seedPrompt: "My account is locked and I need someone to verify access.",
        seedConversation: [],
      },
      "My account is locked and I need someone to verify access.",
    ),
  },
];
/**
 * English text of the Privacy Policy and Terms of Use. Each section is
 * `{ heading, p1.., li1.. }`: keys starting with `li` render as bullet items,
 * every other key (besides `heading`) as a paragraph, in the order written.
 * Every leaf is a string. No em dashes.
 */
export const legalEn = {
  common: {
    lastUpdatedLabel: "Last updated",
    lastUpdated: "4 December 2026",
    navLabel: "Legal",
    privacyLink: "Privacy",
    termsLink: "Terms",
  },
  privacy: {
    meta: {
      title: "Privacy Policy",
      description: "What Cadence collects, why, who receives it, and how to delete it.",
    },
    title: "Privacy Policy",
    intro:
      "Cadence is a tool for planning, scheduling and publishing posts to Instagram and Threads. It is run by Thomas Stefen Mardianto, an individual (the operator, \"we\"). This policy explains what the app stores, why, who else receives data, and how you can remove it.",
    sections: {
      operator: {
        heading: "Who runs Cadence",
        p1: "Cadence is operated by Thomas Stefen Mardianto, a private individual in Indonesia. You can reach the operator at thomasstefenm@gmail.com.",
      },
      collect: {
        heading: "What we collect and store",
        p1: "We store only what the app needs to work:",
        li1: "Member account: your name, your email address and a password hash. Sign-in is handled by Convex Auth. We never store your password in plain text.",
        li2: "Your content: posts, drafts, ideas, schedules, comments and the brand profile you write, plus the files you upload.",
        li3: "Instagram and Threads connections: when you connect an account, the access tokens Meta gives us are stored, and access tokens for connected accounts are encrypted at rest with AES-256-GCM. They are used only to publish and read analytics for that account.",
        li4: "Google Photos connection: if you connect Google, the access token Google gives us is encrypted at rest with AES-256-GCM, like the other connected-account tokens.",
        li5: "Imported media: when you pick photos from Google Photos, the selected files are copied into Cadence storage so they can be attached to posts.",
        li6: "Activity records: an audit log of who changed what inside the workspace (it never contains tokens or passwords), AI usage counters per member and day (counts only, not prompts), and rate-limit records.",
        li7: "Sign-in session: when you sign in, a session token is kept in your browser's local storage (not a cookie). The access token in it lasts about 1 hour and is renewed while your session lasts, and a session ends after at most 30 days. Signing out removes it.",
        li8: "Public site statistics: the public pages count page views and button clicks without cookies. They record a random per-tab session id, the page path, the referring site's host name and a coarse device class (mobile, tablet or desktop). They do not record IP addresses or user agents. Raw events are deleted after 90 days and only daily totals are kept.",
      },
      use: {
        heading: "Why we use it",
        p1: "We use your data only to provide the features you ask for: publishing and scheduling posts, showing analytics, running the inbox and calendar, and powering the AI assistant. We do not sell your data, we do not show ads, and we do not build advertising profiles.",
      },
      thirdParties: {
        heading: "Who else receives data",
        p1: "Cadence relies on these services. Each one receives only what its feature needs:",
        li1: "Meta (Instagram and Threads APIs): the captions, media and schedule details of posts you publish, and the account tokens needed to act for your connected accounts. Meta returns analytics and comments for those accounts.",
        li2: "Google (Photos Picker API): used only for members who connect Google. Google receives the sign-in and the choice of photos you make in its picker. We receive the photos you select.",
        li3: "Anthropic (Claude models): when you use the AI copilot, your prompt and the parts of your own content and brand profile needed to answer are sent to Anthropic to generate the reply.",
        li4: "OpenAI or Voyage AI (text embeddings): the app uses one of these, depending on how it is set up, to turn your content text into numeric embeddings so the copilot can find relevant material. The text being embedded is sent to that provider.",
        p3: "To be exact: Anthropic receives your prompts and the content needed to answer them. OpenAI or Voyage AI receives the text of your content to embed. Their own retention policies apply: https://www.anthropic.com/legal/privacy, https://openai.com/policies/privacy-policy and https://www.voyageai.com/privacy. Photos and other data from Google Photos are not sent to these AI providers.",
        li5: "Vercel: hosts the website and web application.",
        li6: "Convex: hosts the database and file storage, including your account, content, encrypted tokens and imported media.",
        p2: "These providers process data under their own terms and privacy policies. We do not give your data to anyone else, except where the law requires it.",
      },
      googleLimitedUse: {
        heading: "Google API Services User Data Policy (Limited Use)",
        p1: "Cadence's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements: https://developers.google.com/terms/api-services-user-data-policy",
        p1b: "Cadence requests one Google scope, https://www.googleapis.com/auth/photospicker.mediaitems.readonly, which lets you pick photos in Google's own picker and lets us read only the ones you pick. Cadence requests no other Google scopes.",
        p2: "In plain terms:",
        li1: "Data from Google APIs is used only to import the photos you select into Cadence, so you can use them in your posts.",
        li2: "Transfer: we transfer it to others only as needed to provide or improve user-facing features, for security purposes, or to comply with applicable law.",
        li3: "Ads: we do not use it for advertising, including retargeting or interest-based ads.",
        li4: "Humans: no one reads it, except with your consent, for security or abuse investigation, for legal reasons, or for aggregated and anonymised internal operations.",
        li5: "It is not used to train generalised AI or machine learning models.",
      },
      retention: {
        heading: "How long we keep data, and how to delete it",
        p1: "We keep your data while your account exists. You can remove it in these ways:",
        li1: "Delete Gallery items: removing an item in the Gallery deletes that file from Cadence storage, including photos imported from Google Photos.",
        li2: "Disconnect Google: disconnecting in Integrations revokes the Google token and deletes it. You can also revoke access at any time at https://myaccount.google.com/permissions.",
        li3: "Disconnect Meta accounts: disconnecting an Instagram or Threads account deletes its stored token.",
        li4: "Delete your account: there is no self-service account deletion yet. Ask the workspace owner to remove your account, or email thomasstefenm@gmail.com. We will delete your member record and the data tied to it. Deletion requests are handled within 30 days.",
        p2: "Backups held by our hosting providers may keep deleted data for a short time before it is overwritten.",
      },
      security: {
        heading: "Security",
        p1: "Connected-account tokens are encrypted at rest with AES-256-GCM, passwords are stored only as hashes, and access to the workspace is limited by member roles. No system is perfectly secure, so we cannot promise absolute protection. If you find a security problem, please email us.",
      },
      children: {
        heading: "Children",
        p1: "Cadence is not for anyone under 13, and we do not knowingly collect data from children. If you think a child has given us data, contact us and we will delete it.",
      },
      changes: {
        heading: "Changes to this policy",
        p1: "If we change this policy, we will update the date at the top. For a material change, we will also tell members inside the app or by email where we can.",
      },
      contact: {
        heading: "Contact",
        p1: "Questions or requests about your data: Thomas Stefen Mardianto, thomasstefenm@gmail.com.",
      },
    },
  },
  terms: {
    meta: {
      title: "Terms of Use",
      description: "The rules for using Cadence.",
    },
    title: "Terms of Use",
    intro:
      "These terms apply when you use Cadence, a personal and small-team tool for planning and publishing to Instagram and Threads, operated by Thomas Stefen Mardianto (the operator, \"we\").",
    sections: {
      acceptance: {
        heading: "Acceptance",
        p1: "By creating an account or using Cadence, you agree to these terms and to our Privacy Policy. If you do not agree, do not use the service.",
      },
      accounts: {
        heading: "Accounts and roles",
        p1: "Accounts are created by invitation or by the workspace owner. Keep your sign-in details private and tell us if you think someone else has used them. Members have roles (for example owner, admin, editor and viewer) that decide what they can do. You are responsible for what happens under your account.",
      },
      use: {
        heading: "Acceptable use",
        p1: "Use Cadence lawfully and in good faith. Do not:",
        li1: "publish content that is illegal, hateful, deceptive or infringes someone else's rights;",
        li2: "send spam or try to get around platform limits;",
        li3: "try to break, probe or overload the service, or access data that is not yours;",
        li4: "break the rules of the platforms you connect. You must follow Meta's Platform Terms, the Instagram and Threads policies, and the Google API Services User Data Policy and Google's terms.",
        p2: "We may suspend access that breaks these rules.",
      },
      content: {
        heading: "Your content",
        p1: "What you create and upload stays yours. You give us a limited licence to store, process and transmit it only as needed to run the service for you, for example to publish a post you scheduled or to answer an AI request. You are responsible for having the right to use the content and media you add.",
      },
      thirdParty: {
        heading: "Third-party services",
        p1: "Cadence works with Meta, Google, Anthropic, OpenAI or Voyage AI, Vercel and Convex. Those services have their own terms, and they can change or stop working without notice. We are not responsible for their outages, limits or decisions, such as a platform rejecting a post.",
      },
      ai: {
        heading: "AI output",
        p1: "The AI copilot can be wrong, incomplete or unsuitable. You are the editor of everything you publish. Check AI suggestions before you use them.",
      },
      warranty: {
        heading: "No warranty",
        p1: "Cadence is provided \"as is\" and \"as available\", without any warranty of any kind. We do not promise that it will be uninterrupted, error-free, or that scheduled posts will always publish on time.",
      },
      liability: {
        heading: "Limitation of liability",
        p1: "To the extent the law allows, we are not liable for indirect or consequential loss, lost profits, lost data or lost reach arising from your use of Cadence. Our total liability for any claim is limited to the amount you paid us for the service in the past 12 months, which for a free service is zero.",
      },
      termination: {
        heading: "Termination",
        p1: "You can stop using Cadence at any time and ask for your account to be removed. We may suspend or end access if you break these terms or if we shut the service down. Sections that by their nature should survive, such as liability and governing law, will survive.",
      },
      law: {
        heading: "Governing law",
        p1: "These terms are governed by the laws of Indonesia. Disputes will be handled by the competent courts in Indonesia.",
      },
      changes: {
        heading: "Changes",
        p1: "We may update these terms. The date at the top shows the latest version. If you keep using Cadence after a change, you accept the new terms.",
      },
      contact: {
        heading: "Contact",
        p1: "Thomas Stefen Mardianto, thomasstefenm@gmail.com.",
      },
    },
  },
};

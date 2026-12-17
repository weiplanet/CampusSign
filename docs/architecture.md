# CampusSign architecture

This diagram shows the runtime components, trust boundaries, and primary data flows implemented in the repository.

```mermaid
flowchart LR
  subgraph Clients["Browser clients"]
    Team["Communications team"]
    Studio["Studio UI<br/>Next.js React components"]
    Player["Display player<br/>/player/:screenId"]
  end

  subgraph App["CampusSign · Next.js 16"]
    Proxy["Auth proxy<br/>protects /studio"]

    subgraph ServerUI["App Router server pages"]
      Overview["Overview and campaign ledger"]
      Campaigns["Campaign composer and editor"]
      Screens["Screen directory and rotations"]
      Members["Team management"]
    end

    subgraph API["Route handlers"]
      CampaignAPI["POST /api/campaigns and<br/>PATCH /api/campaigns/:id"]
      Publish["PATCH /api/campaigns/:id/publish"]
      MediaCampaigns["POST /api/media-campaigns"]
      ScreenAPI["/api/screens and<br/>/api/playlists/:id/order"]
      MemberAPI["/api/members"]
      PlayerAPI["/api/player/:screenId/active"]
      MediaAPI["Private media proxy routes"]
    end

    Validation["Application validation<br/>schema · schedule · targets · roles"]
  end

  subgraph Supabase["Supabase Cloud"]
    Auth["Auth<br/>email/password and invitations"]
    DB[("Postgres<br/>tenant data and playlists")]
    RLS["RLS policies and<br/>security-definer functions"]
    Storage[("Private Storage<br/>images · video · PDF pages")]
  end

  Team --> Studio
  Studio --> Proxy
  Proxy <--> Auth
  Proxy --> ServerUI

  Overview --> DB
  Campaigns --> CampaignAPI
  Campaigns --> Publish
  Campaigns --> MediaCampaigns
  Screens --> ScreenAPI
  Members --> MemberAPI

  CampaignAPI --> Validation
  Publish --> Validation
  MediaCampaigns --> Validation
  ScreenAPI --> Validation
  MemberAPI --> Validation

  Validation --> RLS
  RLS --> DB
  MemberAPI --> Auth

  Studio -->|browser upload| Storage
  Studio -->|asset metadata and PDF pages| DB
  MediaAPI --> Storage

  Player -->|device cookie, poll every 5 seconds| PlayerAPI
  PlayerAPI --> RLS
  PlayerAPI --> DB
  Player -->|current media| MediaAPI
```

## Main boundaries

- The browser never receives the Supabase service-role key. Invitations, member email lookup, pairing challenges, device playback and device media signing run server-side.
- Supabase Auth establishes identity; tenant membership and RLS enforce data access. Application role checks provide an additional boundary for publishing, screen management, and member management.
- Media files live in private Storage. The application stores tenant-scoped metadata in Postgres and serves previews and playback through server proxy routes that enforce member access or active-screen eligibility.
- A signed-out browser obtains a five-minute challenge at `/pair`. An authenticated manager claims it in Studio. Each display polls every five seconds; the database verifies the credential digest against that screen before returning the rotation and updating its heartbeat at most every 30 seconds. Studio previews use a separate membership-checked function.

## Operating modes

```mermaid
flowchart TD
  Start["Application starts"] --> Configured{"Supabase URL and anon key set?"}
  Configured -->|No| Demo["Interactive demo<br/>fictional fixtures + temporary browser cookie"]
  Configured -->|Yes| Cloud["Authenticated cloud mode<br/>Supabase persistence and RLS"]
```

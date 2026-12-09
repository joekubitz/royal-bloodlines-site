export type Conversation = {
  id: string;
  name?: string;
  display_name?: string;
  kind: string;
  description?: string;
  agency_name?: string;
  channel_scope?: string;
  channel_key?: string;
  sort_order?: number;
  is_managed_channel?: boolean;
  is_read_only?: boolean;
  is_muted?: boolean;
  can_send?: boolean;
  unread_count?: number;
  last_message?: string;
  last_sender_name?: string;
  updated_at?: string;
  opponent_id?: string;
};

export type Message = {
  id: string;
  body: string;
  sender_id?: string;
  sender_name?: string;
  created_at: string;
  is_mine?: boolean;
  edited_at?: string;
  deleted_at?: string;
  is_pinned?: boolean;
  reply_to_id?: string;
};

export type Inbox = {
  conversations: Conversation[];
  current_user_id: string;
  writes_enabled: boolean;
  writable_conversation_ids: string[];
};

export type Member = {
  id: string;
  display_name?: string;
  name?: string;
  role?: string;
};

export type TypingUser = {
  user_id: string;
  display_name?: string;
};

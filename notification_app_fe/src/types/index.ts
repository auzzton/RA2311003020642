export type NotificationType = "Placement" | "Result" | "Event";

export type Notification = {
  ID: string;
  Type: NotificationType;
  Message: string;
  Timestamp: string;
};

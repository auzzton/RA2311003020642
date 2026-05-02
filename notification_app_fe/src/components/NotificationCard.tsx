"use client";

import {
  Card,
  CardContent,
  Chip,
  Typography,
  Box,
} from "@mui/material";
import WorkIcon from "@mui/icons-material/Work";
import SchoolIcon from "@mui/icons-material/School";
import EventIcon from "@mui/icons-material/Event";
import type { Notification, NotificationType } from "@/types";

const typeConfig: Record<
  NotificationType,
  { color: string; bg: string; icon: React.ReactElement; label: string }
> = {
  Placement: {
    color: "#1565c0",
    bg: "#e3f2fd",
    icon: <WorkIcon sx={{ fontSize: 14 }} />,
    label: "Placement",
  },
  Result: {
    color: "#2e7d32",
    bg: "#e8f5e9",
    icon: <SchoolIcon sx={{ fontSize: 14 }} />,
    label: "Result",
  },
  Event: {
    color: "#e65100",
    bg: "#fff3e0",
    icon: <EventIcon sx={{ fontSize: 14 }} />,
    label: "Event",
  },
};

function formatTimestamp(ts: string): string {
  const date = new Date(ts);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function NotificationCard({ notification }: { notification: Notification }) {
  const config = typeConfig[notification.Type];

  return (
    <Card
      sx={{
        borderLeft: `4px solid ${config.color}`,
        transition: "transform 0.15s, box-shadow 0.15s",
        "&:hover": {
          transform: "translateY(-2px)",
          boxShadow: "0 6px 20px rgba(0,0,0,0.12)",
        },
      }}
    >
      <CardContent sx={{ pb: "12px !important" }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 1 }}>
          <Chip
            icon={config.icon}
            label={config.label}
            size="small"
            sx={{
              backgroundColor: config.bg,
              color: config.color,
              fontWeight: 600,
              fontSize: "0.7rem",
              "& .MuiChip-icon": { color: config.color },
            }}
          />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.3 }}>
            {formatTimestamp(notification.Timestamp)}
          </Typography>
        </Box>

        <Typography variant="body2" sx={{ fontWeight: 500, color: "text.primary", lineHeight: 1.4 }}>
          {notification.Message}
        </Typography>
      </CardContent>
    </Card>
  );
}

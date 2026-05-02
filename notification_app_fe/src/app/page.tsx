"use client";

import { useState, useEffect, useCallback } from "react";
import {
  AppBar,
  Toolbar,
  Typography,
  Container,
  Tabs,
  Tab,
  Box,
  Grid,
  CircularProgress,
  TextField,
  Button,
  Alert,
  Badge,
  IconButton,
  Tooltip,
} from "@mui/material";
import NotificationsIcon from "@mui/icons-material/Notifications";
import RefreshIcon from "@mui/icons-material/Refresh";
import NotificationCard from "@/components/NotificationCard";
import { getNotifications, getPriorityNotifications } from "@/lib/api";
import { log } from "@/lib/log";
import type { Notification } from "@/types";

export default function Home() {
  const [tab, setTab] = useState(0);
  const [all, setAll] = useState<Notification[]>([]);
  const [priority, setPriority] = useState<Notification[]>([]);
  const [topN, setTopN] = useState(10);
  const [inputN, setInputN] = useState("10");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNotifications();
      setAll(data);
      await log("info", "page", `loaded ${data.length} notifications`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "failed to load";
      setError(msg);
      await log("error", "page", `failed to fetch notifications: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPriority = useCallback(async (n: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getPriorityNotifications(n);
      setPriority(data);
      await log("info", "page", `loaded priority inbox, top ${n}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "failed to load";
      setError(msg);
      await log("error", "page", `failed to fetch priority notifications: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    loadPriority(topN);
  }, [loadAll, loadPriority, topN]);

  const handleApplyN = () => {
    const n = parseInt(inputN);
    if (!isNaN(n) && n > 0) {
      setTopN(n);
    }
  };

  const handleRefresh = () => {
    if (tab === 0) loadAll();
    else loadPriority(topN);
  };

  return (
    <Box sx={{ minHeight: "100vh", backgroundColor: "background.default" }}>
      <AppBar position="sticky" elevation={0} sx={{ backgroundColor: "#1565c0" }}>
        <Toolbar>
          <Badge badgeContent={all.length || null} color="error" sx={{ mr: 1.5 }}>
            <NotificationsIcon />
          </Badge>
          <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>
            Campus Notifications
          </Typography>
          <Tooltip title="Refresh">
            <IconButton color="inherit" onClick={handleRefresh} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          textColor="inherit"
          sx={{ px: 2, "& .MuiTabs-indicator": { backgroundColor: "#fff" } }}
        >
          <Tab label={`All (${all.length})`} />
          <Tab label="Priority Inbox" />
        </Tabs>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {loading && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress />
          </Box>
        )}

        {!loading && tab === 0 && (
          <Grid container spacing={2}>
            {all.map((n) => (
              <Grid key={n.ID} size={{ xs: 12, sm: 6, md: 4 }}>
                <NotificationCard notification={n} />
              </Grid>
            ))}
            {all.length === 0 && (
              <Grid size={12}>
                <Typography sx={{ color: "text.secondary", textAlign: "center", py: 6 }}>
                  No notifications right now.
                </Typography>
              </Grid>
            )}
          </Grid>
        )}

        {!loading && tab === 1 && (
          <Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                mb: 3,
                flexWrap: "wrap",
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Show top
              </Typography>
              <TextField
                size="small"
                type="number"
                value={inputN}
                onChange={(e) => setInputN(e.target.value)}
                sx={{ width: 80 }}
                slotProps={{ htmlInput: { min: 1, max: 100 } }}
              />
              <Button variant="contained" size="small" onClick={handleApplyN}>
                Apply
              </Button>
              <Typography variant="caption" color="text.secondary">
                Ranked by type weight (Placement &gt; Result &gt; Event) + recency
              </Typography>
            </Box>

            <Grid container spacing={2}>
              {priority.map((n, i) => (
                <Grid key={n.ID} size={{ xs: 12, sm: 6, md: 4 }}>
                  <Box sx={{ position: "relative" }}>
                    <Box
                      sx={{
                        position: "absolute",
                        top: -8,
                        left: -8,
                        zIndex: 1,
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        backgroundColor: "#1565c0",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {i + 1}
                    </Box>
                    <NotificationCard notification={n} />
                  </Box>
                </Grid>
              ))}
              {priority.length === 0 && (
                <Grid size={12}>
                  <Typography sx={{ color: "text.secondary", textAlign: "center", py: 6 }}>
                    No notifications found.
                  </Typography>
                </Grid>
              )}
            </Grid>
          </Box>
        )}
      </Container>
    </Box>
  );
}

import React, { useState, useEffect } from "react";
import io from "socket.io-client";
import "./App.css";

// Service Worker registration
const registerServiceWorker = async () => {
  if ("serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      console.log("Service Worker registered:", registration);
      return registration;
    } catch (error) {
      console.error("Service Worker registration failed:", error);
    }
  }
};

// Web Push subscription
// const subscribeToWebPush = async (userId) => {
//   try {
//     const registration = await registerServiceWorker();

//     const subscription = await registration.pushManager.subscribe({
//       userVisibleOnly: true,
//       applicationServerKey: import.meta.env.VITE_VAPID_PUBLIC_KEY
//     });

//     // Send subscription to server
//     await fetch('http://localhost:5000/api/push/subscribe', {
//       method: 'POST',
//       headers: {
//         'Content-Type': 'application/json',
//       },
//       body: JSON.stringify({
//         userId,
//         subscription
//       }),
//     });

//     console.log('Subscribed to web push notifications');
//   } catch (error) {
//     console.error('Failed to subscribe to web push:', error);
//   }
// };

// In App.jsx, modify the subscribeToWebPush function
const subscribeToWebPush = async (userId) => {
  try {
    // First, check and request permission
    if (!("Notification" in window)) {
      console.log("Notifications not supported, skipping web push");
      return;
    }

    // Check permission
    if (Notification.permission === "denied") {
      console.log("Notification permission denied, skipping web push");
      return;
    }

    let permission = Notification.permission;

    if (permission === "default") {
      permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
      console.log("Notification permission denied");
      return; // Exit if permission not granted
    }

    const registration = await registerServiceWorker();

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: import.meta.env.VITE_VAPID_PUBLIC_KEY,
    });

    // Send subscription to server
    await fetch("http://localhost:5000/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId,
        subscription,
      }),
    });

    console.log("Subscribed to web push notifications");
  } catch (error) {
    console.error("Failed to subscribe to web push:", error);
  }
};

function App() {
  const [userId, setUserId] = useState("");
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const [targetUserId, setTargetUserId] = useState("");

  // Add this useEffect to your App.jsx
  useEffect(() => {
    const requestNotificationPermission = async () => {
      if ("Notification" in window) {
        if (Notification.permission === "default") {
          const permission = await Notification.requestPermission();
          console.log("Notification permission:", permission);
        }
      } else {
        console.log("This browser does not support notifications");
      }
    };

    requestNotificationPermission();
  }, []);

  // Generate unique user ID for each tab
  useEffect(() => {
    const tabId = `user_${Date.now()}_${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    setUserId(tabId);
  }, []);

  // Initialize socket connection
  useEffect(() => {
    if (userId) {
      const newSocket = io("http://localhost:5000");

      newSocket.on("connect", () => {
        setIsConnected(true);
        console.log("Connected to server");

        // Register user with server
        newSocket.emit("register_user", userId);

        // Subscribe to web push notifications
        subscribeToWebPush(userId);
      });

      newSocket.on("disconnect", () => {
        setIsConnected(false);
        console.log("Disconnected from server");
      });

      newSocket.on("new_notification", (notification) => {
        console.log("New notification received:", notification);
        setNotifications((prev) => [notification, ...prev]);
        setNotificationCount((prev) => prev + 1);

        // Show browser notification if page is not visible
        if (document.hidden) {
          showBrowserNotification(notification);
        }
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [userId]);

  const showBrowserNotification = (notification) => {
    if (Notification.permission === "granted") {
      new Notification(`New ${notification.type}`, {
        body: notification.message,
        icon: "/notification-icon.png",
        badge: "/badge-icon.png",
      });
    }
  };

  // Request notification permission
  useEffect(() => {
    if (Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  const sendTestNotification = async (type) => {

    if (!targetUserId.trim()) {
    alert('Please enter a target user ID first! Copy it from another tab.');
    return;
  }

    try {
      await fetch("http://localhost:5000/api/notifications/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type,
          fromUser: "test_user",
          toUser: targetUserId,
          postId: `post_${Date.now()}`,
          message: `You received a new ${type}!`,
        }),
      });
      console.log(`✅ Sent ${type} from ${userId} to ${targetUserId}`);
    } catch (error) {
      console.error("Error sending test notification:", error);
    }
  };

  const sendBulkNotifications = async () => {

     if (!targetUserId.trim()) {
    alert('Please enter a target user ID for bulk notifications!');
    return;
  }

    try {
      await fetch("http://localhost:5000/api/notifications/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          count: 100,
        type: 'like',
        fromUser: userId,        // Sender (current tab)
        toUser: targetUserId     // Target user (specified tab)
        }),
      });
    } catch (error) {
      console.error("Error sending bulk notifications:", error);
    }
  };

  const clearNotifications = () => {
    setNotifications([]);
    setNotificationCount(0);
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Instagram-Level Notification System</h1>
        <div className="user-info">
          <p>
            User ID: <code>{userId}</code>
          </p>
          <p>
            Status:
            <span className={isConnected ? "connected" : "disconnected"}>
              {isConnected ? " Connected" : " Disconnected"}
            </span>
          </p>
          <p>
            Notifications:{" "}
            <span className="notification-count">{notificationCount}</span>
          </p>
        </div>
      </header>

      <main className="main-content">
        <div className="controls">
          <h2>Test Notifications</h2>
          <div className="user-target">
          <label style={{ display: "block", marginBottom: "10px" }}>
            <span style={{ fontWeight: "bold", fontSize: "15px", color: "#333" }}>
              Send notification TO:
            </span>
            <div style={{ position: "relative", marginTop: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", position: "relative" }}>
                <input
                  type="text"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  placeholder="Paste user ID from another tab here"
                  required
                  style={{
                    flex: 1,
                    padding: "12px 40px 12px 16px",
                    border: "1.5px solid #7c3aed",
                    borderRadius: "8px",
                    fontSize: "15px",
                    background: "#f8f8ff",
                    boxShadow: "0 2px 8px rgba(124, 58, 237, 0.08)",
                    outline: "none",
                    transition: "border-color 0.2s",
                  }}
                  onFocus={e => e.target.style.borderColor = "#4f46e5"}
                  onBlur={e => e.target.style.borderColor = "#7c3aed"}
                />
                <span style={{
                  position: "absolute",
                  right: "16px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  display: "flex",
                  alignItems: "center",
                  height: "22px"
                }}>
                </span>
              </div>
            </div>
          </label>
          </div>
          <br></br>
          <div className="button-group">
            <button onClick={() => sendTestNotification("like")}>
              Send Like Notification
            </button>
            <button onClick={() => sendTestNotification("like")}>
              Send Like Notification
            </button>
            <button onClick={() => sendTestNotification("comment")}>
              Send Comment Notification
            </button>
            <button onClick={() => sendTestNotification("share")}>
              Send Share Notification
            </button>
            <button onClick={sendBulkNotifications} className="bulk-btn">
              Send 100 Bulk Notifications
            </button>
            <button onClick={clearNotifications} className="clear-btn">
              Clear Notifications
            </button>
          </div>
        </div>

        <div className="notifications-panel">
          <h2>Live Notifications</h2>
          <div className="notifications-list">
            {notifications.length === 0 ? (
              <p>
                No notifications yet. Open multiple tabs and send test
                notifications!
              </p>
            ) : (
              notifications.map((notification, index) => (
                <div key={index} className="notification-item">
                  <div className="notification-type">
                    {notification.type.toUpperCase()}
                  </div>
                  <div className="notification-content">
                    <p>{notification.message}</p>
                    <small>From: {notification.fromUser}</small>
                    <small>
                      Time:{" "}
                      {new Date(notification.timestamp).toLocaleTimeString()}
                    </small>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;

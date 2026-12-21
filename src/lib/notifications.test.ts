import { describe, expect, it } from "vitest";
import {
  collapseDuplicateNotifications,
  filterNotificationsForRole,
  notificationVisibleToUser,
} from "@/lib/notifications";

describe("collapseDuplicateNotifications (TC-033 / NOT-001)", () => {
  it("keeps one card per eventKey", () => {
    const items = [
      {
        id: "1",
        title: "Request accepted — pay to start",
        link: "/customer/requests/a/pay",
        eventKey: "service_request:a:ACCEPTED",
        createdAt: "2026-11-26T17:59:15Z",
        isRead: false,
      },
      {
        id: "2",
        title: "Request accepted — pay to start",
        link: "/customer/requests/a/pay",
        eventKey: "service_request:a:ACCEPTED",
        createdAt: "2026-11-26T17:57:17Z",
        isRead: false,
      },
    ];
    expect(collapseDuplicateNotifications(items)).toHaveLength(1);
    expect(collapseDuplicateNotifications(items)[0]?.id).toBe("1");
  });

  it("collapses legacy rows by title+link when eventKey missing", () => {
    const items = [
      {
        id: "n1",
        title: "Request accepted — pay to start",
        link: "/pay",
        eventKey: null,
        createdAt: new Date(),
        isRead: true,
      },
      {
        id: "n2",
        title: "Request accepted — pay to start",
        link: "/pay",
        eventKey: null,
        createdAt: new Date(),
        isRead: false,
      },
      {
        id: "n3",
        title: "New message",
        link: "/messages/1",
        eventKey: null,
        createdAt: new Date(),
        isRead: false,
      },
    ];
    const out = collapseDuplicateNotifications(items);
    expect(out.map((i) => i.id)).toEqual(["n1", "n3"]);
  });
});

describe("filterNotificationsForRole", () => {
  const items = [
    { id: "1", link: "/customer/jobs/1" },
    { id: "2", link: "/construction/invitations/2" },
    { id: "3", link: null },
    { id: "4", link: "/projects" },
  ];

  it("hides trader/admin links from customers", () => {
    const out = filterNotificationsForRole(items, "CLIENT");
    expect(out.map((i) => i.id)).toEqual(["1", "3"]);
  });

  it("hides customer links from traders", () => {
    const out = filterNotificationsForRole(items, "CONTRACTOR");
    expect(out.map((i) => i.id)).toEqual(["2", "3", "4"]);
  });
});

describe("notificationVisibleToUser", () => {
  const participants = { clientId: "customer", contractorId: "trader" };

  it("shows a chat alert only to the person who was messaged", () => {
    const toTrader = {
      title: "New message",
      link: "/construction/messages/thread-1",
    };
    const toCustomer = {
      title: "New message",
      link: "/customer/messages/thread-1",
    };

    expect(notificationVisibleToUser(toTrader, "trader", participants)).toBe(true);
    expect(notificationVisibleToUser(toTrader, "customer", participants)).toBe(false);
    expect(notificationVisibleToUser(toTrader, "someone-else", participants)).toBe(false);
    expect(notificationVisibleToUser(toCustomer, "customer", participants)).toBe(true);
    expect(notificationVisibleToUser(toCustomer, "trader", participants)).toBe(false);
  });
});

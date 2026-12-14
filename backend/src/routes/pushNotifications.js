const express = require("express");
const { requireAuth } = require("../authToken");
const {
  getPublicKey,
  getSubscriptionStatus,
  listInternalNotifications,
  markInternalNotificationRead,
  markMediaNotificationsRead,
  removeSubscription,
  saveNotificationPreferences,
  saveSubscription,
  sendToUserIds,
} = require("../services/pushNotificationService");

const { sendManualMediaNotification } = require('../services/manualMediaNotificationService');
const { getDeveloperMode, setDeveloperMode } = require('../services/developerModeService');
const { getNoticeSettings, saveTemplate, deleteTemplate, publishNotice, withdrawNotice, getUnreadNotice, acknowledgeNotice } = require('../services/appNoticeService');
const router = express.Router();
router.use("/push", requireAuth);

const sendError = (res, error, fallback) => res
  .status(error.status || 500)
  .json({ error: error.status ? error.message : fallback });

router.get('/push/notice', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.json({ notice: await getUnreadNotice(req.auth.userId) });
  } catch (error) {
    return sendError(res, error, '안내를 불러오지 못했습니다.');
  }
});

router.patch('/push/notice/:id/read', async (req, res) => {
  try {
    await acknowledgeNotice(req.auth.userId, req.params.id);
    return res.json({ ok: true });
  } catch (error) {
    return sendError(res, error, '안내 확인을 저장하지 못했습니다.');
  }
});

router.get('/push/developer-mode/notice', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.json(await getNoticeSettings(req.auth.userId));
  } catch (error) {
    return sendError(res, error, '게시된 안내를 불러오지 못했습니다.');
  }
});

router.post('/push/developer-mode/templates', async (req, res) => {
  try {
    return res.json(await saveTemplate(req.auth.userId, req.body?.message));
  } catch (error) {
    return sendError(res, error, '문구를 저장하지 못했습니다.');
  }
});

router.delete('/push/developer-mode/templates/:id', async (req, res) => {
  try {
    await deleteTemplate(req.auth.userId, req.params.id);
    return res.json({ ok: true });
  } catch (error) {
    return sendError(res, error, '저장한 문구를 삭제하지 못했습니다.');
  }
});

router.put('/push/developer-mode/notice', async (req, res) => {
  try {
    return res.json({ updated: await publishNotice(req.auth.userId, req.body?.message, req.body?.groups, req.body?.isErrorNotice === true) });
  } catch (error) {
    return sendError(res, error, '안내를 게시하지 못했습니다.');
  }
});

router.delete('/push/developer-mode/notice/:id', async (req, res) => {
  try {
    await withdrawNotice(req.auth.userId, req.params.id);
    return res.json({ notice: null });
  } catch (error) {
    return sendError(res, error, '안내 게시를 중단하지 못했습니다.');
  }
});

router.get('/push/developer-mode', async (req, res) => {
  try {
    return res.json(await getDeveloperMode(req.auth.userId));
  } catch (error) {
    return sendError(res, error, '개발자 모드를 불러오지 못했습니다');
  }
});

router.put('/push/developer-mode', async (req, res) => {
  try {
    return res.json(await setDeveloperMode(req.auth.userId, req.body.enabled));
  } catch (error) {
    return sendError(res, error, '개발자 모드를 저장하지 못했습니다');
  }
});

router.post('/push/developer-mode/notify-media', async (req, res) => {
  try {
    return res.json(await sendManualMediaNotification({
      actorId: req.auth.userId,
      groups: req.body.groups,
      message: req.body.message,
      isErrorNotice: req.body.isErrorNotice === true,
      requestId: req.body.requestId,
    }));
  } catch (error) {
    return sendError(res, error, '알림 발송 결과를 확인하지 못했습니다. 같은 요청을 다시 확인해주세요');
  }
});

router.get("/push/vapid-public-key", (req, res) => {
  try {
    return res.json({ publicKey: getPublicKey() });
  } catch (error) {
    console.error("VAPID 공개키 조회 오류:", error);
    return res.status(500).json({ error: "푸시 알림 설정을 불러오지 못했습니다" });
  }
});

router.get("/push/status", async (req, res) => {
  try {
    return res.json(await getSubscriptionStatus(req.auth.userId));
  } catch (error) {
    return sendError(res, error, "알림 상태를 불러오지 못했습니다");
  }
});

router.put("/push/preferences", async (req, res) => {
  try {
    return res.json(await saveNotificationPreferences(req.auth.userId, req.body.preferences));
  } catch (error) {
    return sendError(res, error, "상세 알림 설정을 저장하지 못했습니다");
  }
});

router.get("/push/notifications", async (req, res) => {
  try {
    return res.json(await listInternalNotifications(req.auth.userId));
  } catch (error) {
    return sendError(res, error, "앱 알림을 불러오지 못했습니다");
  }
});

router.patch("/push/notifications/:id/read", async (req, res) => {
  try {
    return res.json(await markInternalNotificationRead(req.auth.userId, req.params.id));
  } catch (error) {
    return sendError(res, error, "알림을 확인 처리하지 못했습니다");
  }
});

router.patch("/push/media-notifications/read", async (req, res) => {
  try {
    return res.json(await markMediaNotificationsRead(req.auth.userId, req.body.mediaIds));
  } catch (error) {
    return sendError(res, error, "미디어 알림을 확인 처리하지 못했습니다");
  }
});

router.post("/push/subscribe", async (req, res) => {
  try {
    const result = await saveSubscription({
      userId: req.auth.userId,
      subscription: req.body.subscription,
      userAgent: req.get("user-agent"),
    });
    return res.status(201).json(result);
  } catch (error) {
    console.error("푸시 구독 저장 오류:", error);
    return sendError(res, error, "알림을 켜지 못했습니다");
  }
});

router.delete("/push/unsubscribe", async (req, res) => {
  try {
    if (!req.body.endpoint) {
      return res.status(400).json({ error: "구독 해제 정보가 필요합니다" });
    }
    return res.json(await removeSubscription({
      userId: req.auth.userId,
      endpoint: req.body.endpoint,
    }));
  } catch (error) {
    return sendError(res, error, "알림을 끄지 못했습니다");
  }
});

router.post("/push/test", async (req, res) => {
  try {
    const result = await sendToUserIds([req.auth.userId], {
      title: "HoTube 알림 테스트",
      body: "푸시 알림이 정상적으로 연결되었습니다.",
      url: "/mypage",
      tag: `test-${req.auth.userId}`,
    });
    return res.json(result);
  } catch (error) {
    console.error("테스트 푸시 발송 오류:", error);
    return sendError(res, error, "테스트 알림을 보내지 못했습니다");
  }
});

module.exports = router;

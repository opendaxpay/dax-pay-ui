<script lang="ts" setup>
  import type {
    ComplaintNegoResult,
    ComplaintNotifyRecordResult,
    ComplaintResult,
  } from '#/api/payment/order/complaint.api';

  import { computed, onUnmounted, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { ChannelLogo } from '@daxpay/ui-biz/channel';
  import { useOwnRouteQuery } from '@daxpay/ui-biz/hooks/useOwnRouteQuery';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';
  import { useClipboard } from '@vueuse/core';

  import { ComplaintApi } from '#/api/payment/order/complaint.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useOrderLabels } from '#/views/payment/order/composables/useOrderLabels';

  defineOptions({ name: 'ComplaintDetail' });

  /** 投诉详情路由(静态隐藏子页, 三个入口共用: 投诉工单列表/通道商户工作台子页/支付详情投诉区块) */
  const COMPLAINT_DETAIL_PATH = '/trade/complaint/detail';

  const router = useRouter();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();
  const { copy } = useClipboard();
  // 支付通道展示名(通道编码 → 10 语种名称, 缺失映射回退原编码)
  const { channelLabel } = useOrderLabels();

  const loading = ref(false);
  const detail = ref<ComplaintResult>({});
  const negoList = ref<ComplaintNegoResult[]>([]);
  const negoLoading = ref(false);
  // 回调记录(通道投诉通知接收台账, 加载失败不阻断详情)
  const notifyRecords = ref<ComplaintNotifyRecordResult[]>([]);
  const notifyLoading = ref(false);

  // 用户投诉图片(微信经代理下载为对象 URL, 支付宝为公网 URL 直连)
  const payerImages = ref<{ mediaId: string; url?: string }[]>([]);
  const payerImageLoading = ref(false);
  // 协商记录图片(资源 ID → 可渲染 URL), 与投诉图片各自独立解析
  const negoImageMap = ref<Map<string, string>>(new Map());
  // 协商记录下载失败(过期/异常)的资源 ID, 避免下载进行中误判为"图片已过期"
  const negoFailedImageIds = ref<Set<string>>(new Set());
  const negoImageLoading = ref(false);
  // 协商图片加载序号, 防止切换单据或重复同步时旧请求覆盖新状态
  let negoImageSeq = 0;
  // 代理下载产生的对象 URL, 离开页面/切换单据时统一释放
  const objectUrls: string[] = [];

  // 回复表单(上传凭证保留本地预览 URL, 提交后释放)
  const replyContent = ref('');
  const replyImages = ref<{ name: string; token: string; url?: string }[]>([]);
  const uploadLoading = ref(false);
  const actionLoading = ref(false);
  const syncOneLoading = ref(false);
  // 处理信息折叠(默认收起, 不占主视野)
  const showOps = ref(false);
  // 用户投诉正文超长时折叠(默认约 6 行, 避免把协商记录与回复区推出视野)
  const contentExpanded = ref(false);
  const contentOverflow = computed(() => (detail.value.complaintContent || '').length > 160);
  const contentCollapsed = computed(() => contentOverflow.value && !contentExpanded.value);

  // 路由参数门控: 仅本页签激活时取 query, 缺参时展示占位
  const routeQuery = useOwnRouteQuery(COMPLAINT_DETAIL_PATH);
  const isValid = computed(() => Boolean(routeQuery.value?.id));
  const complaintId = computed(() => (routeQuery.value?.id ? String(routeQuery.value.id) : ''));

  // 统一状态文案/颜色(与后端 ComplaintStatusEnum 对齐)
  const statusOptions = computed(() => [
    // 待处理
    { label: $t('payment.order.complaint.status.pending'), value: 'pending' },
    // 处理中
    { label: $t('payment.order.complaint.status.processing'), value: 'processing' },
    // 已完结
    { label: $t('payment.order.complaint.status.finished'), value: 'finished' },
  ]);

  // 投诉平台选项(仅开放支付宝/微信, 抖音平台暂无真实通道 API)
  const platformOptions = computed(() => [
    // 支付宝
    { label: $t('payment.order.complaint.platform.alipay'), value: 'alipay' },
    // 微信
    { label: $t('payment.order.complaint.platform.wechat'), value: 'wechat' },
  ]);

  /** 状态圆点颜色(静态字面量, 保证 Tailwind 可扫描生成) */
  const STATUS_DOT: Record<string, string> = {
    finished: 'bg-green-500',
    pending: 'bg-orange-500',
    processing: 'bg-blue-500',
  };

  const statusDotClass = computed(() => STATUS_DOT[detail.value.status ?? ''] ?? 'bg-gray-400');

  function statusLabel(status?: string): string {
    const hit = statusOptions.value.find((o) => o.value === status);
    return hit ? hit.label : status || '-';
  }

  function platformLabel(platform?: string): string {
    const hit = platformOptions.value.find((o) => o.value === platform);
    return hit ? hit.label : platform || '-';
  }

  // 投诉类型选项(微信 problem_type 枚举; 支付宝为标签串直出, 未命中回退原码)
  const complaintTypeOptions = computed(() => [
    // 退款问题
    { label: $t('payment.order.complaint.type.refund'), value: 'REFUND' },
    // 服务未生效
    { label: $t('payment.order.complaint.type.serviceNotWork'), value: 'SERVICE_NOT_WORK' },
    // 重复支付
    { label: $t('payment.order.complaint.type.multiplePayment'), value: 'MULTIPLE_PAYMENT' },
    // 未收到商品
    { label: $t('payment.order.complaint.type.productNotReceived'), value: 'PRODUCT_NOT_RECEIVED' },
    // 商品质量问题
    { label: $t('payment.order.complaint.type.productQuality'), value: 'PRODUCT_QUALITY' },
    // 服务与描述不符
    { label: $t('payment.order.complaint.type.serviceNotAsDescribed'), value: 'SERVICE_NOT_AS_DESCRIBED' },
    // 未经授权的支付
    { label: $t('payment.order.complaint.type.unauthorizedPayment'), value: 'UNAUTHORIZED_PAYMENT' },
    // 其他问题
    { label: $t('payment.order.complaint.type.others'), value: 'OTHERS' },
  ]);

  function complaintTypeLabel(type?: string): string {
    const hit = complaintTypeOptions.value.find((o) => o.value === type);
    return hit ? hit.label : type || '-';
  }

  // 联系方式脱敏展示
  function maskContact(contact?: string): string {
    if (!contact) return '-';
    if (contact.length <= 7) return contact;
    return `${contact.slice(0, 3)}****${contact.slice(-4)}`;
  }

  // 通道投诉能力判断(详情由后端下发 abilities)
  function hasAbility(ability: string): boolean {
    return detail.value.abilities?.includes(ability) ?? false;
  }

  /** 可回复: 未完结 + 有管理权限 + 通道支持回复 */
  const canReply = computed(() => {
    return detail.value.status !== 'finished' && hasPermission(PermCodes.Trade.Complaint.MANAGE) && hasAbility('REPLY');
  });

  /** 可反馈完结: 未完结 + 有管理权限 + 通道支持完结 */
  const canFinish = computed(() => {
    return (
      detail.value.status !== 'finished' && hasPermission(PermCodes.Trade.Complaint.MANAGE) && hasAbility('FINISH')
    );
  });

  /** 可单笔同步刷新: 有管理权限 + 通道支持单笔回查 */
  const canSyncOne = computed(() => {
    return hasPermission(PermCodes.Trade.Complaint.MANAGE) && hasAbility('SYNC_ONE');
  });

  // 回调处理状态文案/颜色(复用同步记录状态词条)
  function notifyStatusLabel(status?: string): string {
    if (status === 'success') return $t('payment.order.complaint.sync.status.success');
    if (status === 'failed') return $t('payment.order.complaint.sync.status.failed');
    if (status === 'skipped') return $t('payment.order.complaint.sync.status.skipped');
    return status || '-';
  }

  function notifyStatusColor(status?: string): string {
    if (status === 'success') return 'green';
    if (status === 'failed') return 'red';
    return 'default';
  }

  // 协商方向: 用户灰 / 商户蓝 / 平台紫
  function negoDirectionLabel(direction?: string): string {
    if (direction === 'merchant') return $t('payment.order.complaint.nego.merchant');
    if (direction === 'platform') return $t('payment.order.complaint.nego.platform');
    return $t('payment.order.complaint.nego.user');
  }

  function negoAvatarClass(direction?: string): string {
    if (direction === 'merchant') return 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400';
    if (direction === 'platform') return 'bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400';
    return 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400';
  }

  function negoBubbleClass(direction?: string): string {
    if (direction === 'merchant') return 'border-blue-100 bg-blue-50/70 dark:border-blue-500/20 dark:bg-blue-500/10';
    if (direction === 'platform')
      return 'border-purple-100 bg-purple-50/70 dark:border-purple-500/20 dark:bg-purple-500/10';
    return 'border-border bg-muted/50';
  }

  function negoAvatarText(direction?: string): string {
    if (direction === 'merchant') return 'M';
    if (direction === 'platform') return 'P';
    return 'U';
  }

  // 解析图片资源列表(后端存 JSON 数组字符串)
  function parseImageIds(raw?: string): string[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }

  /**
   * 图片资源标识 → 可渲染地址
   *
   * 支付宝回复凭证以 `图片地址|文件Key` 形式落库, 仅前段是图片地址(带 Key 整串请求会被 CDN 拒绝);
   * 页面经 HTTPS 访问时 http 资源会被浏览器按混合内容拦截, 统一升级为 https。
   */
  function toRenderableImageUrl(raw: string): string {
    const url = raw.includes('|') ? raw.slice(0, raw.indexOf('|')) : raw;
    if (url.startsWith('http://') && window.location.protocol === 'https:') {
      return `https://${url.slice('http://'.length)}`;
    }
    return url;
  }

  /** 协商记录图片: 已解析 URL 的资源(下载失败/过期项不渲染, 由失败提示兜底) */
  function negoLoadedImages(nego: ComplaintNegoResult): string[] {
    return parseImageIds(nego.imageIds)
      .map((id) => negoImageMap.value.get(id))
      .filter((url): url is string => !!url);
  }

  /** 协商记录是否存在拉取失败(过期)的图片 */
  function negoHasExpiredImage(nego: ComplaintNegoResult): boolean {
    return parseImageIds(nego.imageIds).some((id) => negoFailedImageIds.value.has(id));
  }

  /** 解析后端时间串(东八区墙钟 yyyy-MM-dd HH:mm:ss) */
  function parseDate(value?: string): number {
    if (!value) return 0;
    const time = new Date(value.replace(' ', 'T')).getTime();
    return Number.isNaN(time) ? 0 : time;
  }

  /** 剩余时长文案(分钟以下按 1 分钟计) */
  function humanizeRemain(ms: number): string {
    const mins = Math.max(1, Math.round(ms / 60_000));
    if (mins < 60) return $t('payment.order.complaint.detailPage.durM', { m: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return $t('payment.order.complaint.detailPage.durHm', { h: hours, m: mins % 60 });
    return $t('payment.order.complaint.detailPage.durDh', { d: Math.floor(hours / 24), h: hours % 24 });
  }

  /** 处理时限剩余(超时显示已超时时长, 已完结不展示) */
  const remainText = computed(() => {
    if (!detail.value.deadline || detail.value.status === 'finished') return '';
    const diff = parseDate(detail.value.deadline) - Date.now();
    const text = humanizeRemain(Math.abs(diff));
    return diff < 0 || detail.value.overdue
      ? $t('payment.order.complaint.detailPage.overdueBy', { time: text })
      : $t('payment.order.complaint.detailPage.remain', { time: text });
  });

  /** 时限剩余比例(用于进度条宽度, 超时为 0) */
  const remainPercent = computed(() => {
    const start = parseDate(detail.value.complaintTime);
    const end = parseDate(detail.value.deadline);
    if (!start || !end || end <= start) return 0;
    const left = end - Date.now();
    return Math.min(100, Math.max(0, Math.round((left / (end - start)) * 100)));
  });

  const remainToneClass = computed(() => {
    if (detail.value.overdue) return 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400';
    if (remainPercent.value < 25) return 'bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400';
    return 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400';
  });

  const percentBarClass = computed(() => {
    if (detail.value.overdue) return 'bg-red-500';
    if (remainPercent.value < 25) return 'bg-orange-500';
    return 'bg-blue-500';
  });

  /** 处理进度三步(待处理 → 商户/平台回复 → 已完结) */
  const steps = computed(() => {
    const replied = (detail.value.replyCount ?? 0) > 0;
    const finished = detail.value.status === 'finished';
    return [
      {
        key: 'pending',
        title: $t('payment.order.complaint.detailPage.step.pending'),
        desc: formatDateTime(detail.value.complaintTime) || '-',
        state: 'done',
      },
      {
        key: 'replied',
        title: $t('payment.order.complaint.detailPage.step.replied'),
        desc: replied
          ? $t('payment.order.complaint.detailPage.repliedTimes', { count: detail.value.replyCount })
          : $t('payment.order.complaint.detailPage.step.unreplied'),
        state: replied ? 'done' : finished ? 'done' : 'current',
      },
      {
        key: 'finished',
        title: $t('payment.order.complaint.detailPage.step.finished'),
        desc: finished ? formatDateTime(detail.value.finishTime) || '' : '-',
        state: finished ? 'done' : '',
      },
    ];
  });

  function stepDotClass(state: string): string {
    if (state === 'done') return 'border-blue-500 bg-blue-500';
    if (state === 'current') return 'border-blue-500 bg-background ring-4 ring-blue-500/10';
    return 'border-gray-300 bg-background dark:border-gray-600';
  }

  function stepLineClass(index: number): string {
    const next = steps.value[index + 1];
    return next && next.state === 'done' ? 'bg-blue-200 dark:bg-blue-500/40' : 'bg-border';
  }

  /** 释放代理下载与预览产生的对象 URL */
  function clearObjectUrls() {
    negoImageSeq++;
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    objectUrls.length = 0;
    payerImages.value = [];
    negoImageMap.value = new Map();
    negoFailedImageIds.value = new Set();
    negoImageLoading.value = false;
    replyImages.value = replyImages.value.map((item) => {
      if (item.url) URL.revokeObjectURL(item.url);
      return { ...item, url: undefined };
    });
  }

  /**
   * 加载用户投诉图片
   *
   * 微信临时图片资源必须经主应用代理下载(直连会暴露通道凭据), 且临时资源会过期;
   * 支付宝无 IMAGE 能力, 资源本身就是公网 URL, 直接交给 a-image 加载。
   */
  async function loadPayerImages() {
    payerImages.value = [];
    const id = detail.value.id;
    const mediaIds = parseImageIds(detail.value.payerImageIds);
    if (mediaIds.length === 0 || !id) return;
    if (!hasAbility('IMAGE')) {
      payerImages.value = mediaIds.map((mediaId) => ({ mediaId, url: toRenderableImageUrl(mediaId) }));
      return;
    }
    payerImageLoading.value = true;
    try {
      const loaded = await Promise.all(
        mediaIds.map(async (mediaId) => {
          try {
            const blob = await ComplaintApi.downloadImage(id, mediaId);
            // 业务异常(过期/能力不支持)时后端回 JSON 体而非图片, 按失败项处理
            if (blob.type.includes('json')) return { mediaId };
            const url = URL.createObjectURL(blob);
            objectUrls.push(url);
            return { mediaId, url };
          } catch {
            // 临时资源过期是预期场景, 失败项原位提示, 不阻断其余图片
            return { mediaId };
          }
        }),
      );
      payerImages.value = loaded;
      if (loaded.some((item) => !item.url)) {
        message.error($t('payment.order.complaint.imageExpired'));
      }
    } finally {
      payerImageLoading.value = false;
    }
  }

  async function loadNegotiations() {
    const id = detail.value.id;
    if (!id) return;
    negoLoading.value = true;
    try {
      const { data } = await ComplaintApi.negotiationList(id);
      negoList.value = data || [];
    } finally {
      negoLoading.value = false;
    }
    await loadNegoImages();
  }

  /**
   * 加载协商记录图片
   *
   * 协商记录的图片资源与投诉单图片不是同一批(用户在协商中另发的图), 不能靠 ID 关联投诉图片;
   * 微信临时 URL 每次拉取都变, 关联也永远对不上, 故按资源 ID 逐个解析。
   * 已下载的投诉图片直接复用; 通道无图片下载能力时资源本身是公网 URL, 直连渲染。
   */
  async function loadNegoImages() {
    const seq = ++negoImageSeq;
    const id = detail.value.id;
    negoImageMap.value = new Map();
    negoFailedImageIds.value = new Set();
    negoImageLoading.value = false;
    if (!id) return;
    const ids = [...new Set(negoList.value.flatMap((nego) => parseImageIds(nego.imageIds)))];
    if (ids.length === 0) return;
    const loaded = new Map(payerImages.value.filter((item) => item.url).map((item) => [item.mediaId, item.url!]));
    if (!hasAbility('IMAGE')) {
      const nextMap = new Map<string, string>();
      for (const mediaId of ids) nextMap.set(mediaId, toRenderableImageUrl(mediaId));
      negoImageMap.value = nextMap;
      return;
    }
    negoImageLoading.value = true;
    try {
      await Promise.all(
        ids.map(async (mediaId) => {
          const existed = loaded.get(mediaId);
          if (existed) {
            if (seq === negoImageSeq) negoImageMap.value.set(mediaId, existed);
            return;
          }
          try {
            const blob = await ComplaintApi.downloadImage(id, mediaId);
            // 业务异常(过期/能力不支持)时后端回 JSON 体而非图片, 按失败项处理
            if (blob.type.includes('json') || blob.size === 0) {
              if (seq === negoImageSeq) negoFailedImageIds.value.add(mediaId);
              return;
            }
            const url = URL.createObjectURL(blob);
            // 加载期间已切换单据或重新同步时立即释放, 避免内存泄漏与旧结果回写
            if (seq !== negoImageSeq) {
              URL.revokeObjectURL(url);
              return;
            }
            objectUrls.push(url);
            negoImageMap.value.set(mediaId, url);
          } catch {
            // 临时资源过期是预期场景, 仅标记失败项, 不阻断其余图片
            if (seq === negoImageSeq) negoFailedImageIds.value.add(mediaId);
          }
        }),
      );
    } finally {
      if (seq === negoImageSeq) negoImageLoading.value = false;
    }
  }

  /** 加载投诉回调记录(辅助排查信息, 失败不影响详情与协商记录) */
  async function loadNotifyRecords() {
    const id = detail.value.id;
    if (!id) return;
    notifyLoading.value = true;
    try {
      const { data } = await ComplaintApi.notifyRecordList(id);
      notifyRecords.value = data || [];
    } catch {
      // 回调记录拉取失败保持空态, 不阻断详情展示
      notifyRecords.value = [];
    } finally {
      notifyLoading.value = false;
    }
  }

  /** 重新拉取详情(回复/同步后刷新状态与能力集) */
  async function refreshDetail() {
    const id = detail.value.id;
    if (!id) return;
    const { data } = await ComplaintApi.getById(id);
    if (data) detail.value = data;
  }

  async function loadDetail() {
    const id = complaintId.value;
    if (!id) return;
    loading.value = true;
    replyContent.value = '';
    replyImages.value = [];
    negoList.value = [];
    notifyRecords.value = [];
    contentExpanded.value = false;
    clearObjectUrls();
    try {
      const { data } = await ComplaintApi.getById(id);
      if (data) detail.value = data;
      await Promise.all([loadNegotiations(), loadNotifyRecords(), loadPayerImages()]);
    } finally {
      loading.value = false;
    }
  }

  // 同一路由内切换投诉单(从列表再次进入)时重新加载; 门控保证缓存/非激活态不触发
  watch(
    complaintId,
    (id) => {
      if (id) loadDetail();
    },
    { immediate: true },
  );

  /**
   * 单笔同步刷新
   *
   * 按通道投诉单号回查单笔, 覆盖 7 天窗口外老投诉/已完结单的状态变更与图片资源重取;
   * 同步会更新投诉单与协商记录, 成功后详情、时间线、图片一并重载。
   */
  async function handleSyncOne() {
    const id = detail.value.id;
    if (!id) return;
    syncOneLoading.value = true;
    try {
      const { data } = await ComplaintApi.syncOne(id);
      if (data) detail.value = data;
      await Promise.all([loadNegotiations(), loadNotifyRecords(), loadPayerImages()]);
      message.success($t('payment.order.complaint.confirm.syncOneSuccess'));
    } finally {
      syncOneLoading.value = false;
    }
  }

  /**
   * 上传处理凭证图片
   *
   * 先转 base64 交后端换取通道侧凭证 token, 回复时随 imageTokens 一起提交;
   * 返回 false 阻止 a-upload 走默认上传。本地对象 URL 用于凭证缩略预览。
   */
  async function handleUploadImage(file: File) {
    const id = detail.value.id;
    if (!id) return false;
    uploadLoading.value = true;
    try {
      const fileBase64 = await fileToBase64(file);
      const { data } = await ComplaintApi.uploadImage({ complaintId: id, fileName: file.name, fileBase64 });
      if (data) {
        const url = URL.createObjectURL(file);
        objectUrls.push(url);
        replyImages.value.push({ token: data, name: file.name, url });
        message.success($t('payment.order.complaint.uploadSuccess'));
      }
    } finally {
      uploadLoading.value = false;
    }
    return false;
  }

  /** 读取文件为 base64(去掉 data:image/...;base64, 前缀) */
  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        const result = String(reader.result);
        resolve(result.slice(result.indexOf(',') + 1));
      });
      reader.addEventListener('error', reject);
      reader.readAsDataURL(file);
    });
  }

  function removeReplyImage(token: string) {
    const hit = replyImages.value.find((item) => item.token === token);
    if (hit?.url) URL.revokeObjectURL(hit.url);
    replyImages.value = replyImages.value.filter((item) => item.token !== token);
  }

  async function handleReply() {
    const id = detail.value.id;
    if (!id) return;
    if (!replyContent.value.trim()) {
      message.warning($t('payment.order.complaint.replyRequired'));
      return;
    }
    actionLoading.value = true;
    try {
      await ComplaintApi.reply({
        id,
        content: replyContent.value.trim(),
        imageTokens: replyImages.value.map((item) => item.token),
      });
      message.success($t('payment.order.complaint.replySuccess'));
      replyContent.value = '';
      replyImages.value = [];
      // 回复会落本地协商记录并翻转状态, 详情与时间线同步刷新
      await Promise.all([refreshDetail(), loadNegotiations()]);
    } finally {
      actionLoading.value = false;
    }
  }

  // 反馈完结: 通知通道该投诉已处理完成, 不可撤销
  function handleFinish() {
    const id = detail.value.id;
    if (!id) return;
    confirm({
      title: $t('payment.order.complaint.confirm.finishTitle'),
      content: $t('payment.order.complaint.confirm.finishContent'),
      okText: $t('payment.order.complaint.confirm.finishOk'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await ComplaintApi.finish(id);
        message.success($t('payment.order.complaint.confirm.finishSuccess'));
        await refreshDetail();
      },
    });
  }

  /** 查看关联交易: 跳支付交易列表并按资金交易号预填查询 */
  function goTradeList() {
    if (!detail.value.tradeNo) return;
    router.push({ path: '/trade/pay-trade', query: { tradeNo: detail.value.tradeNo } });
  }

  /** 复制文本(单号/渠道单号高频操作) */
  async function copyText(text?: string) {
    if (!text) return;
    try {
      await copy(text);
      message.success($t('common.copySuccess'));
    } catch {
      // 剪贴板不可用时静默失败, 不阻断页面操作
    }
  }

  function goBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push({ path: '/trade/complaint' });
  }

  onUnmounted(() => {
    clearObjectUrls();
  });
</script>

<template>
  <div>
    <RouteQueryMissingState
      v-if="!isValid"
      :description="$t('payment.order.complaint.detailPage.missingId')"
      :back-text="$t('payment.order.complaint.detailPage.back')"
      @back="goBack"
    />
    <div v-else class="m-3">
      <!-- 头部摘要卡: 标题行(返回/单号/操作) + 金额状态行(金额/状态/平台/时限/回复次数) -->
      <a-card variant="borderless" class="rounded-xl shadow-sm">
        <div class="flex items-center gap-3">
          <a-tooltip :title="$t('payment.order.complaint.detailPage.back')">
            <a-button
              type="text"
              class="px-1.5!"
              :aria-label="$t('payment.order.complaint.detailPage.back')"
              @click="goBack"
            >
              <IconifyIcon icon="ant-design:arrow-left-outlined" class="text-base" />
            </a-button>
          </a-tooltip>
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <div class="flex min-w-0 items-center gap-1.5">
              <span class="flex-none text-base font-semibold text-foreground">
                {{ $t('payment.order.complaint.detail') }}
              </span>
              <span class="mx-0.5 flex-none font-normal text-gray-300 dark:text-gray-600">·</span>
              <span class="min-w-0 truncate font-mono text-sm font-normal text-muted-foreground">
                {{ detail.complaintNo || '-' }}
              </span>
              <a-button type="link" size="small" class="flex-none px-1!" @click="copyText(detail.complaintNo)">
                {{ $t('common.copy') }}
              </a-button>
            </div>
          </div>
          <a-spin v-if="loading" size="small" />
          <div class="flex flex-none items-center gap-2">
            <a-button v-if="canSyncOne" :loading="syncOneLoading" @click="handleSyncOne">
              {{ $t('payment.order.complaint.action.syncOne') }}
            </a-button>
            <a-button v-if="canFinish" danger @click="handleFinish">
              {{ $t('payment.order.complaint.action.finish') }}
            </a-button>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span v-if="detail.amount != null || detail.tradeAmount != null" class="inline-flex items-baseline gap-1.5">
            <span class="text-xs text-muted-foreground">
              {{
                detail.amount != null
                  ? $t('payment.order.complaint.field.complaintAmount')
                  : $t('payment.order.complaint.field.tradeAmount')
              }}
            </span>
            <span class="text-2xl font-bold text-foreground">{{
              formatAmount(detail.amount ?? detail.tradeAmount)
            }}</span>
          </span>
          <span class="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
            <i class="h-2 w-2 shrink-0 rounded-full" :class="statusDotClass"></i>
            {{ statusLabel(detail.status) }}
          </span>
          <span class="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ChannelLogo v-if="detail.channel" :channel="detail.channel" :product="detail.product" :size="18" />
            {{ platformLabel(detail.platform) }} · {{ complaintTypeLabel(detail.complaintType) }}
          </span>
          <span
            v-if="detail.status !== 'finished' && remainText"
            class="rounded-full px-2.5 py-0.5 text-xs"
            :class="remainToneClass"
          >
            {{ remainText }}
          </span>
          <span
            v-if="detail.status === 'finished'"
            class="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
          >
            {{ $t('payment.order.complaint.detailPage.step.finished') }}
            <template v-if="detail.finishTime"> · {{ formatDateTime(detail.finishTime) }}</template>
          </span>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.complaint.detailPage.repliedTimes', { count: detail.replyCount ?? 0 }) }}
          </span>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.complaint.detailPage.lastSync') }} {{ formatDateTime(detail.syncTime) || '-' }}
          </span>
        </div>
      </a-card>

      <!-- 主体: 左栏摘要(处理进度/关联交易/商户应用/通道信息/处理信息) + 主区(投诉正文/协商记录/回复) -->
      <div class="mt-4 flex flex-col gap-4 xl:flex-row">
        <aside class="flex w-full shrink-0 flex-col gap-3 self-start xl:sticky xl:top-3 xl:w-[296px]">
          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-3 flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-foreground">{{
                $t('payment.order.complaint.detailPage.section.progress')
              }}</span>
              <span class="flex-none text-xs text-muted-foreground">
                {{
                  detail.status === 'finished'
                    ? $t('payment.order.complaint.detailPage.step.finished')
                    : detail.overdue
                      ? $t('payment.order.complaint.overdueTag')
                      : $t('payment.order.complaint.status.processing')
                }}
              </span>
            </div>
            <div class="relative">
              <div v-for="(step, index) in steps" :key="step.key" class="relative flex gap-2.5 pb-4 last:pb-0">
                <span class="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2" :class="stepDotClass(step.state)"></span>
                <span
                  v-if="index < steps.length - 1"
                  class="absolute left-[7px] top-[18px] bottom-0 w-0.5"
                  :class="stepLineClass(index)"
                ></span>
                <div class="min-w-0">
                  <div class="text-[13px] font-medium text-foreground">{{ step.title }}</div>
                  <div v-if="step.desc" class="mt-0.5 break-all text-xs text-muted-foreground">{{ step.desc }}</div>
                </div>
              </div>
            </div>
            <div v-if="detail.status !== 'finished' && detail.deadline" class="mt-3">
              <div class="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <i
                  class="block h-full rounded-full transition-all"
                  :class="percentBarClass"
                  :style="{ width: `${remainPercent}%` }"
                ></i>
              </div>
              <div class="mt-1.5 flex items-center justify-between gap-2 text-xs">
                <span class="text-muted-foreground">
                  {{
                    $t('payment.order.complaint.detailPage.deadlineHint', {
                      time: formatDateTime(detail.deadline) || '-',
                    })
                  }}
                </span>
                <span class="flex-none" :class="detail.overdue ? 'font-medium text-red-500' : 'text-muted-foreground'">
                  {{ remainText }}
                </span>
              </div>
            </div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-2 flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-foreground">{{
                $t('payment.order.complaint.detailPage.section.trade')
              }}</span>
              <a-button v-if="detail.tradeNo" type="link" size="small" class="flex-none px-0!" @click="goTradeList">
                {{ $t('payment.order.complaint.action.viewTrade') }}
              </a-button>
            </div>
            <template v-if="detail.tradeNo">
              <div class="flex items-center gap-1">
                <span class="truncate font-mono text-xs text-foreground">{{ detail.tradeNo }}</span>
                <a-button type="link" size="small" class="flex-none px-0!" @click="copyText(detail.tradeNo)">
                  {{ $t('common.copy') }}
                </a-button>
              </div>
              <div class="mt-1.5 text-xs text-muted-foreground">
                {{ $t('payment.order.field.amount') }}
                <span class="font-medium text-foreground">{{ formatAmount(detail.tradeAmount) }}</span>
              </div>
              <div class="mt-1 break-all text-xs text-muted-foreground">
                {{ $t('payment.order.field.outOrderNo') }}
                <span class="font-mono">{{ detail.outOrderNo || '-' }}</span>
              </div>
              <div class="mt-1 break-all text-xs text-muted-foreground">
                {{ $t('payment.order.complaint.detailPage.merchantTradeNo') }}
                <span class="font-mono">{{ detail.outTradeNo || '-' }}</span>
              </div>
            </template>
            <div v-else class="text-xs text-muted-foreground">-</div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-2 text-sm font-semibold text-foreground">{{
              $t('payment.order.complaint.detailPage.section.merchantApp')
            }}</div>
            <div class="text-xs text-muted-foreground">
              {{ $t('payment.order.complaint.field.mch') }}
              <span class="text-foreground">{{ detail.mchName || detail.mchNo || '-' }}</span>
            </div>
            <div class="mt-1.5 text-xs text-muted-foreground">
              {{ $t('payment.order.complaint.field.app') }}
              <span class="text-foreground">{{ detail.appName || detail.appId || '-' }}</span>
            </div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-2 text-sm font-semibold text-foreground">{{
              $t('payment.order.complaint.detailPage.section.channel')
            }}</div>
            <div class="text-[13px] text-foreground">{{ channelLabel(detail.channel) || '-' }}</div>
            <div class="mt-1.5 break-all text-xs text-muted-foreground">
              {{ $t('payment.order.field.channelMch') }}
              <span class="text-foreground">{{ detail.channelMchName || '-' }}</span>
            </div>
            <div class="mt-0.5 break-all text-xs text-muted-foreground">
              {{ $t('payment.order.field.channelMchNo') }}
              <span class="font-mono">{{ detail.channelMchNo || '-' }}</span>
            </div>
            <div class="mt-1.5 break-all text-xs text-muted-foreground">
              {{ $t('payment.order.complaint.field.channelComplaintId') }}
              <span class="font-mono">{{ detail.channelComplaintId || '-' }}</span>
            </div>
            <div class="mt-1.5 break-all text-xs text-muted-foreground">
              {{ $t('payment.order.complaint.field.complaintNo') }}
              <span class="font-mono">{{ detail.complaintNo || '-' }}</span>
            </div>
            <div class="mt-1.5 text-xs text-muted-foreground">
              {{ $t('payment.order.complaint.field.platform') }}
              <span class="text-foreground">{{ platformLabel(detail.platform) }}</span>
            </div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <button type="button" class="flex w-full items-center gap-2 text-left" @click="showOps = !showOps">
              <span class="flex-none text-sm font-semibold text-foreground">{{
                $t('payment.order.complaint.detailPage.section.ops')
              }}</span>
              <span class="min-w-0 truncate text-xs text-muted-foreground">
                {{ $t('payment.order.complaint.detailPage.lastSync') }} {{ formatDateTime(detail.syncTime) || '-' }}
              </span>
              <IconifyIcon
                icon="ant-design:down-outlined"
                class="ml-auto flex-none text-xs text-muted-foreground transition-transform"
                :class="showOps ? 'rotate-180' : ''"
              />
            </button>
            <div v-if="showOps" class="mt-3 space-y-2.5 border-t border-border pt-3">
              <div class="flex items-center justify-between gap-3 text-xs">
                <span class="flex-none text-muted-foreground">{{
                  $t('payment.order.complaint.field.channelStatus')
                }}</span>
                <span class="break-all text-right font-medium text-foreground">{{ detail.channelStatus || '-' }}</span>
              </div>
              <div class="flex items-center justify-between gap-3 text-xs">
                <span class="flex-none text-muted-foreground">{{ $t('payment.order.complaint.field.syncTime') }}</span>
                <span class="text-foreground">{{ formatDateTime(detail.syncTime) || '-' }}</span>
              </div>
              <div class="flex items-center justify-between gap-3 text-xs">
                <span class="flex-none text-muted-foreground">{{
                  $t('payment.order.complaint.field.finishTime')
                }}</span>
                <span class="text-foreground">{{ formatDateTime(detail.finishTime) || '-' }}</span>
              </div>
              <div class="flex items-center justify-between gap-3 text-xs">
                <span class="flex-none text-muted-foreground">{{ $t('payment.order.field.channel') }}</span>
                <span class="break-all text-right text-foreground">{{ channelLabel(detail.channel) || '-' }}</span>
              </div>
              <div class="text-xs text-muted-foreground">
                {{ $t('payment.order.complaint.detailPage.notifyCount', { count: notifyRecords.length }) }}
              </div>
              <a-spin :spinning="notifyLoading">
                <div v-if="notifyRecords.length > 0" class="divide-y divide-border">
                  <div v-for="record in notifyRecords" :key="record.id" class="py-2 text-xs">
                    <div class="flex items-center gap-2">
                      <span class="flex-none font-mono text-[11px] text-muted-foreground">
                        {{ formatDateTime(record.createTime) }}
                      </span>
                      <span class="min-w-0 truncate text-foreground"
                        >{{ record.eventType || '-' }} / {{ record.actionType || '-' }}</span
                      >
                      <span class="ml-auto flex-none">
                        <a-tag :color="notifyStatusColor(record.status)">{{ notifyStatusLabel(record.status) }}</a-tag>
                      </span>
                    </div>
                    <div class="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">{{
                      record.notifyId || '-'
                    }}</div>
                    <div v-if="record.errorMsg" class="mt-0.5 break-all text-red-500">{{ record.errorMsg }}</div>
                  </div>
                </div>
                <div v-else-if="!notifyLoading" class="py-1 text-xs text-muted-foreground">
                  {{ $t('payment.order.complaint.notifyRecord.empty') }}
                </div>
              </a-spin>
            </div>
          </a-card>
        </aside>

        <div class="flex min-w-0 flex-1 flex-col gap-3">
          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-3 flex items-center gap-2">
              <span class="text-sm font-semibold text-foreground">{{
                $t('payment.order.complaint.detailPage.section.complaint')
              }}</span>
              <span class="ml-auto flex-none text-xs text-muted-foreground">{{
                formatDateTime(detail.complaintTime) || '-'
              }}</span>
            </div>
            <div
              class="rounded-md border border-l-[3px] border-border bg-muted/40 px-3 py-2.5 text-[13px] leading-relaxed break-all whitespace-pre-wrap"
            >
              <div
                v-if="detail.complaintReason && detail.complaintReason !== detail.complaintContent"
                class="mb-1 font-medium text-foreground"
              >
                {{ detail.complaintReason }}
              </div>
              <div :class="contentCollapsed ? 'max-h-[132px] overflow-hidden' : ''">
                <span class="text-foreground">{{ detail.complaintContent || '-' }}</span>
              </div>
            </div>
            <button
              v-if="contentOverflow"
              type="button"
              class="mt-1 text-xs text-primary hover:underline"
              @click="contentExpanded = !contentExpanded"
            >
              {{
                contentExpanded
                  ? $t('payment.order.complaint.detailPage.collapse')
                  : $t('payment.order.complaint.detailPage.expand')
              }}
            </button>
            <!-- 顾客升级/补充内容: 通道(如支付宝 upgrade_content)回传的后续留言, 有值才展示 -->
            <div v-if="detail.upgradeContent" class="mt-2 rounded-md border border-border bg-muted/30 px-3 py-2">
              <div class="mb-1 text-xs font-medium text-muted-foreground">
                {{ $t('payment.order.complaint.detailPage.upgradeContent') }}
              </div>
              <div class="text-[13px] leading-relaxed break-all whitespace-pre-wrap text-foreground">
                {{ detail.upgradeContent }}
              </div>
            </div>
            <a-spin :spinning="payerImageLoading">
              <div v-if="payerImages.length > 0" class="mt-3 flex flex-wrap gap-2">
                <template v-for="image in payerImages" :key="image.mediaId">
                  <a-image v-if="image.url" :src="image.url" :width="96" />
                  <!-- 微信临时图片资源过期: 下载失败项原位提示, 等待同步刷新重新拉取 -->
                  <div
                    v-else
                    class="flex h-24 w-24 items-center justify-center rounded-md bg-muted px-2 text-center text-xs text-muted-foreground"
                  >
                    {{ $t('payment.order.complaint.imageExpired') }}
                  </div>
                </template>
              </div>
            </a-spin>
            <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
              <span>
                {{ $t('payment.order.complaint.field.payerName') }}
                <span class="font-medium text-foreground">{{ detail.payerName || '-' }}</span>
              </span>
              <span>
                {{ $t('payment.order.complaint.field.payerContact') }}
                <span class="font-medium text-foreground">{{ maskContact(detail.payerContact) }}</span>
              </span>
            </div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-3 flex items-center gap-2">
              <span class="text-sm font-semibold text-foreground">
                {{ $t('payment.order.complaint.section.negotiation') }}
              </span>
              <span class="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{{
                negoList.length
              }}</span>
              <!-- 通道投诉详情链接(如支付宝 complain_url), 新窗口打开 -->
              <a-button
                v-if="detail.complainUrl"
                type="link"
                size="small"
                class="ml-auto flex-none px-0!"
                :href="detail.complainUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ $t('payment.order.complaint.detailPage.viewComplain') }}
              </a-button>
            </div>
            <a-spin :spinning="negoLoading">
              <div v-if="negoList.length > 0" class="flex flex-col gap-4">
                <div
                  v-for="nego in negoList"
                  :key="String(nego.id)"
                  class="flex items-start gap-2"
                  :class="nego.direction === 'user' ? '' : 'flex-row-reverse'"
                >
                  <div
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                    :class="negoAvatarClass(nego.direction)"
                  >
                    {{ negoAvatarText(nego.direction) }}
                  </div>
                  <div class="min-w-0 max-w-[640px]">
                    <div
                      class="rounded-lg border px-3 py-2 text-[13px] leading-relaxed break-all whitespace-pre-wrap"
                      :class="negoBubbleClass(nego.direction)"
                    >
                      {{ nego.content || '-' }}
                    </div>
                    <div
                      class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                      :class="nego.direction === 'user' ? '' : 'justify-end'"
                    >
                      <span>{{ negoDirectionLabel(nego.direction) }}</span>
                      <span v-if="nego.operatorName">· {{ nego.operatorName }}</span>
                      <span>· {{ formatDateTime(nego.negoTime) }}</span>
                    </div>
                    <template v-if="parseImageIds(nego.imageIds).length > 0">
                      <div
                        v-if="negoLoadedImages(nego).length > 0"
                        class="mt-1.5 flex flex-wrap gap-1.5"
                        :class="nego.direction === 'user' ? '' : 'justify-end'"
                      >
                        <a-image v-for="url in negoLoadedImages(nego)" :key="url" :src="url" :width="72" />
                      </div>
                      <div
                        v-else-if="negoImageLoading && !negoHasExpiredImage(nego)"
                        class="mt-1.5 flex"
                        :class="nego.direction === 'user' ? '' : 'justify-end'"
                      >
                        <a-spin size="small" />
                      </div>
                      <!-- 微信协商图片为临时 URL, 过期后需单笔同步刷新重新拉取 -->
                      <div
                        v-if="negoHasExpiredImage(nego)"
                        class="mt-1 text-[11px] text-muted-foreground"
                        :class="nego.direction === 'user' ? '' : 'text-right'"
                      >
                        {{ $t('payment.order.complaint.imageExpired') }}
                      </div>
                    </template>
                  </div>
                </div>
              </div>
              <div v-else class="py-4 text-center text-[13px] text-muted-foreground">
                {{ $t('payment.order.complaint.nego.empty') }}
              </div>
            </a-spin>
            <!-- 支付宝通道不提供协商记录同步, 顾客留言需到支付宝商家后台查看 -->
            <div
              v-if="detail.platform === 'alipay'"
              class="mt-3 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground"
            >
              {{ $t('payment.order.complaint.detailPage.negoUnsupported') }}
            </div>
          </a-card>

          <a-card variant="borderless" class="rounded-xl shadow-sm">
            <div class="mb-3 flex items-center gap-2">
              <span class="text-sm font-semibold text-foreground">{{
                $t('payment.order.complaint.detailPage.section.reply')
              }}</span>
              <span class="ml-auto flex-none text-xs text-muted-foreground">
                {{
                  $t('payment.order.complaint.detailPage.replySyncHint', { platform: platformLabel(detail.platform) })
                }}
              </span>
            </div>
            <div
              v-if="detail.status === 'finished'"
              class="rounded-lg bg-muted/60 px-3 py-6 text-center text-[13px] text-muted-foreground"
            >
              {{ $t('payment.order.complaint.detailPage.doneTip') }}
            </div>
            <template v-else-if="canReply">
              <a-textarea
                v-model:value="replyContent"
                :rows="3"
                :maxlength="500"
                show-count
                :placeholder="$t('payment.order.complaint.replyPlaceholder')"
              />
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <a-upload :show-upload-list="false" accept="image/*" :before-upload="handleUploadImage">
                  <a-button size="small" :loading="uploadLoading">
                    {{ $t('payment.order.complaint.action.upload') }}
                  </a-button>
                </a-upload>
                <span class="text-[11px] text-muted-foreground">{{
                  $t('payment.order.complaint.detailPage.uploadHint')
                }}</span>
                <template v-for="image in replyImages" :key="image.token">
                  <div class="relative h-12 w-12 overflow-hidden rounded-md border border-border">
                    <img v-if="image.url" :src="image.url" :alt="image.name" class="h-full w-full object-cover" />
                    <button
                      type="button"
                      class="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/55 text-[10px] leading-none text-white"
                      @click="removeReplyImage(image.token)"
                    >
                      ×
                    </button>
                  </div>
                </template>
                <a-button class="!ml-auto" type="primary" size="small" :loading="actionLoading" @click="handleReply">
                  {{ $t('payment.order.complaint.detailPage.send') }}
                </a-button>
              </div>
            </template>
            <div v-else class="rounded-lg bg-muted/60 px-3 py-6 text-center text-[13px] text-muted-foreground">
              {{ $t('payment.order.complaint.detailPage.replyUnsupported') }}
            </div>
          </a-card>
        </div>
      </div>
    </div>
  </div>
</template>

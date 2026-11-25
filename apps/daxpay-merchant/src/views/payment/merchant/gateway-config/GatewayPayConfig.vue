<script lang="ts" setup>
  import type { ChannelMchOption, LabelValue } from '#/types/web';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { useIsMobile } from '@vben/hooks';
  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { PageShell } from '@daxpay/ui-biz/components/page-shell';

  import {
    type GatewayPayClientEnvParam,
    GatewayPayConfigApi,
    type GatewayPayConfigResult,
  } from '#/api/payment/merchant/gateway-config.api';
  import { MchAppInfoApi, type MchAppInfoResult } from '#/api/payment/merchant/mch-app-info.api';
  import { PayRouteApi } from '#/api/payment/route/pay-route.api';
  import ChannelMerchantSelect from '#/components/channel/ChannelMerchantSelect.vue';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';
  import RouteHitPreviewBlock from '#/views/payment/merchant/shared/RouteHitPreviewBlock.vue';
  import { useRouteHitPreview } from '#/views/payment/merchant/shared/useRouteHitPreview';
  import { PAY_ROUTE_MODE } from '#/views/payment/route/shared/payRoute.constants';
  import { modeDisplayName } from '#/views/payment/route/shared/payRoute.labels';

  import {
    defaultMethodFor,
    GW_CLIENT_ENVS,
    GW_LEVEL,
    GW_PAY_FORM,
    GW_PAY_FORMS,
    type GwLevel,
    type GwPayForm,
    rowKey,
  } from './shared/constants';

  defineOptions({ name: 'GatewayPayConfig' });

  const router = useRouter();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 商户端无 mchNo URL 维度，仅校验 appId
  const routeContext = useRequiredRouteQuery({
    keys: ['appId'],
    messageKey: 'payment.merchant.gatewayConfig.gatewayConfig.missingAppContext',
    fallbackPath: '/mch/app',
  });
  // 模板不解包普通对象, 必须解构为顶层绑定, 否则缺参占位恒不渲染
  const { isValid: routeValid } = routeContext;

  const appId = computed(() => routeContext.query.value.appId);

  const loading = ref(false);
  const editing = ref(false);
  const appInfo = ref<MchAppInfoResult>({});
  // mchNo 由应用信息反查（保存参数需携带，后端按登录态商户强制覆盖）
  const mchNo = computed(() => appInfo.value.mchNo || '');
  const config = ref<GatewayPayConfigResult>({});

  const editLevel = ref<GwLevel>(GW_LEVEL.AUTO);
  // key = clientEnv|payForm
  const clientEnvForm = ref<Record<string, GatewayPayClientEnvParam>>({});

  const methodDirectory = ref<Record<string, LabelValue[]>>({});
  const channelMchMap = ref<Record<string, ChannelMchOption[]>>({});
  const capabilityMap = ref<Record<string, LabelValue[]>>({});

  // 通道路由命中预览（与路由页同源；解构以便模板自动解包 ref）
  const {
    loading: routeHitLoading,
    unavailable: routeHitUnavailable,
    effectiveMode: routeEffectiveMode,
    methodLabel: routeMethodLabel,
    load: loadRouteHit,
    preview: previewRouteHit,
  } = useRouteHitPreview();

  // 移动端(<768px)标识：矩阵改行卡片、AUTO 按环境折叠收纳、编辑操作切换为底部固定栏
  const { isMobile } = useIsMobile();

  // 移动端 AUTO 模式折叠面板默认展开第一个环境（微信，最常用）
  const mobileAutoActiveKeys = ref<string[]>([GW_CLIENT_ENVS[0]!.clientEnv]);

  // 路由命中预览的移动端内联字段名（桌面由表头承担）
  const routePreviewMobileLabels = computed(() => ({
    channelMch: $t('payment.merchant.route.route.channelMerchant'),
    capability: $t('payment.merchant.route.route.payCapability'),
  }));

  const effectiveLevel = computed(() => config.value.level || GW_LEVEL.AUTO);
  const isLevelActive = computed(() => editLevel.value === effectiveLevel.value);

  const showRoutePreview = computed(() => editLevel.value === GW_LEVEL.AUTO || editLevel.value === GW_LEVEL.METHOD);

  const modeHint = computed(() => {
    if (editLevel.value === GW_LEVEL.AUTO) {
      return $t('payment.merchant.gatewayConfig.gatewayConfig.autoModeHint');
    }
    if (editLevel.value === GW_LEVEL.METHOD) {
      return $t('payment.merchant.gatewayConfig.gatewayConfig.methodModeHint');
    }
    return $t('payment.merchant.gatewayConfig.gatewayConfig.directModeHint');
  });

  const routeModeLabel = computed(() => {
    const mode = routeEffectiveMode.value;
    if (!mode) {
      return '—';
    }
    return modeDisplayName(mode === PAY_ROUTE_MODE.BASIC ? PAY_ROUTE_MODE.BASIC : PAY_ROUTE_MODE.SCENE);
  });

  /** 环境名 */
  function clientEnvLabel(clientEnv: string) {
    return $t(`payment.merchant.gatewayConfig.gatewayConfig.clientEnvs.${clientEnv}`);
  }

  /** 环境对应的支付渠道(通道商户与支付能力候选过滤共用) */
  function providerOf(clientEnv: string): string {
    return GW_CLIENT_ENVS.find((sc) => sc.clientEnv === clientEnv)?.provider ?? clientEnv;
  }

  /** 形态名 */
  function payFormLabel(payForm: string) {
    return $t(`payment.merchant.gatewayConfig.gatewayConfig.payForms.${payForm}`);
  }

  /** 初始化编辑表: 4 环境 × 2 形态 */
  function initSceneForm() {
    const form: Record<string, GatewayPayClientEnvParam> = {};
    for (const sc of GW_CLIENT_ENVS) {
      for (const pf of GW_PAY_FORMS) {
        const key = rowKey(sc.clientEnv, pf);
        const serverEnv = config.value.clientEnvs?.find((s) => s.clientEnv === sc.clientEnv && s.payForm === pf);
        form[key] = {
          clientEnv: sc.clientEnv,
          payForm: pf,
          method: serverEnv?.method || '',
          channelMchNo: serverEnv?.channelMchNo || '',
          capability: serverEnv?.capability || '',
        };
      }
    }
    clientEnvForm.value = form;
  }

  function getRow(clientEnv: string, payForm: string) {
    const key = rowKey(clientEnv, payForm);
    if (!clientEnvForm.value[key]) {
      clientEnvForm.value[key] = {
        clientEnv,
        payForm,
        method: '',
        channelMchNo: '',
        capability: '',
      };
    }
    return clientEnvForm.value[key]!;
  }

  function methodOptions(provider: string) {
    return methodDirectory.value[provider] || [];
  }

  function channelMchOptions(clientEnv: string, payForm: string) {
    return channelMchMap.value[rowKey(clientEnv, payForm)] || [];
  }

  function capabilityOptions(clientEnv: string, payForm: string) {
    return capabilityMap.value[rowKey(clientEnv, payForm)] || [];
  }

  async function loadMethodDirectory() {
    const { data } = await PayRouteApi.listMethodDirectoryFlat();
    const map: Record<string, LabelValue[]> = {};
    for (const item of data || []) {
      if (!map[item.provider]) {
        map[item.provider] = [];
      }
      map[item.provider]!.push({ label: item.methodLabel || item.method, value: item.method });
    }
    methodDirectory.value = map;
  }

  function findMethodLabel(provider: string, method: string): string {
    const fromRoute = routeMethodLabel(method);
    if (fromRoute && fromRoute !== method) {
      return fromRoute;
    }
    const list = methodDirectory.value[provider];
    return list?.find((m) => m.value === method)?.label || method;
  }

  /** 当前行用于路由预览的 method */
  function resolveMethodForRow(clientEnv: string, payForm: GwPayForm): string {
    if (editLevel.value === GW_LEVEL.AUTO) {
      return defaultMethodFor(clientEnv, payForm);
    }
    if (editLevel.value === GW_LEVEL.METHOD) {
      return getRow(clientEnv, payForm).method || '';
    }
    return '';
  }

  /**
   * 展示行：AUTO 且 H5/mini 默认 method 相同时合并为一行（支付宝/云闪付/抖音）
   * METHOD/DIRECT 始终拆两行（可分别配置）
   */
  type DisplayFormRow = {
    key: string;
    merged: boolean;
    payForms: GwPayForm[];
    /** 预览/展示用主形态（合并时取 H5） */
    primaryForm: GwPayForm;
  };

  function displayFormRows(clientEnv: string): DisplayFormRow[] {
    if (editLevel.value === GW_LEVEL.AUTO) {
      const h5Method = defaultMethodFor(clientEnv, GW_PAY_FORM.H5);
      const miniMethod = defaultMethodFor(clientEnv, GW_PAY_FORM.MINI);
      if (h5Method && h5Method === miniMethod) {
        return [
          {
            key: `${clientEnv}|merged`,
            payForms: [GW_PAY_FORM.H5, GW_PAY_FORM.MINI],
            merged: true,
            primaryForm: GW_PAY_FORM.H5,
          },
        ];
      }
    }
    return GW_PAY_FORMS.map((pf) => ({
      key: rowKey(clientEnv, pf),
      payForms: [pf],
      merged: false,
      primaryForm: pf,
    }));
  }

  /** 未配置时：同环境另一形态已配置则强调告警，否则灰色降噪 */
  function emptyToneFor(provider: string, clientEnv: string, payForm: GwPayForm): 'emphasize' | 'soft' {
    const method = resolveMethodForRow(clientEnv, payForm);
    if (!method) {
      return 'soft';
    }
    const hit = previewRouteHit(provider, method);
    if (hit.status !== 'notConfigured') {
      return 'soft';
    }
    const sibling = payForm === GW_PAY_FORM.H5 ? GW_PAY_FORM.MINI : GW_PAY_FORM.H5;
    // 合并展示时两形态 method 相同，无 sibling 差异
    if (defaultMethodFor(clientEnv, payForm) === defaultMethodFor(clientEnv, sibling)) {
      return 'soft';
    }
    const siblingMethod = resolveMethodForRow(clientEnv, sibling);
    if (!siblingMethod) {
      return 'soft';
    }
    const siblingHit = previewRouteHit(provider, siblingMethod);
    return siblingHit.status === 'ok' ? 'emphasize' : 'soft';
  }

  /** 路由覆盖摘要：已配置数 / 实际 method 去重后的槽位数 */
  const routeCoverage = computed(() => {
    if (!showRoutePreview.value) {
      return null;
    }
    let total = 0;
    let ok = 0;
    const gapLabels: string[] = [];
    const seenMethods = new Set<string>();
    for (const sc of GW_CLIENT_ENVS) {
      for (const pf of GW_PAY_FORMS) {
        const method = resolveMethodForRow(sc.clientEnv, pf);
        if (!method || seenMethods.has(`${sc.clientEnv}|${method}`)) {
          continue;
        }
        seenMethods.add(`${sc.clientEnv}|${method}`);
        total += 1;
        const hit = previewRouteHit(sc.provider, method);
        if (hit.status === 'ok') {
          ok += 1;
        } else if (
          (hit.status === 'notConfigured' || hit.status === 'noStrategy') && // 仅收集「同环境另一形态已配」的缺口，避免刷屏
          emptyToneFor(sc.provider, sc.clientEnv, pf) === 'emphasize'
        ) {
          gapLabels.push(`${clientEnvLabel(sc.clientEnv)} · ${payFormLabel(pf)}`);
        }
      }
    }
    return { total, ok, gapLabels };
  });

  // ===== 统一设置快捷区(METHOD/DIRECT 编辑态): 选值后一键填充全部格子, 之后仍可逐格调整 =====
  const unifiedMethod = ref('');
  const unifiedChannelMchNo = ref('');
  const unifiedCapability = ref('');
  // 统一设置能力候选: key = clientEnv, 按各环境渠道过滤(能力只归一个渠道, 各环境集合互不重叠)
  const unifiedEnvCapabilityMap = ref<Record<string, LabelValue[]>>({});

  /** 统一设置支付方式候选: 按渠道(环境)分组展示, 应用时按各环境支持性过滤写入 */
  const unifiedMethodGroups = computed<{ label: string; options: LabelValue[] }[]>(() => {
    const groups: { label: string; options: LabelValue[] }[] = [];
    for (const sc of GW_CLIENT_ENVS) {
      const list = methodOptions(sc.provider);
      if (list.length > 0) {
        groups.push({ label: clientEnvLabel(sc.clientEnv), options: list });
      }
    }
    return groups;
  });

  /** 统一设置通道商户候选: 各环境候选合并去重(复用 DIRECT 编辑态已加载的 channelMchMap) */
  const unifiedChannelMchOptions = computed<ChannelMchOption[]>(() => {
    const merged: ChannelMchOption[] = [];
    const seen = new Set<string>();
    for (const list of Object.values(channelMchMap.value)) {
      for (const item of list) {
        if (!seen.has(item.value)) {
          seen.add(item.value);
          merged.push(item);
        }
      }
    }
    return merged;
  });

  /** 统一设置能力候选: 各环境候选按环境顺序合并去重后供下拉展示, 应用时仍按各环境支持性过滤写入 */
  const unifiedCapabilityOptions = computed<LabelValue[]>(() => {
    const merged: LabelValue[] = [];
    const seen = new Set<string>();
    // 按环境声明序合并, 避免异步返回顺序导致候选顺序漂移
    for (const sc of GW_CLIENT_ENVS) {
      for (const item of unifiedEnvCapabilityMap.value[sc.clientEnv] || []) {
        if (!seen.has(item.value)) {
          seen.add(item.value);
          merged.push(item);
        }
      }
    }
    return merged;
  });

  /** 统一设置切换通道商户: 清空能力并按各环境渠道加载该商户的能力候选 */
  async function onUnifiedChannelMchChange(channelMchNo: any) {
    unifiedChannelMchNo.value = channelMchNo || '';
    unifiedCapability.value = '';
    unifiedEnvCapabilityMap.value = {};
    if (!unifiedChannelMchNo.value) {
      return;
    }
    // 能力候选只依赖商户号, 但按环境渠道过滤后才能判断该能力能否写入对应环境
    const results = await Promise.all(
      GW_CLIENT_ENVS.map(async (sc) => {
        const { data } = await GatewayPayConfigApi.listDirectCapabilityCandidates({
          channelMchNo: unifiedChannelMchNo.value,
          provider: sc.provider,
        });
        return { clientEnv: sc.clientEnv, list: data || [] };
      }),
    );
    const map: Record<string, LabelValue[]> = {};
    for (const item of results) {
      map[item.clientEnv] = item.list;
    }
    unifiedEnvCapabilityMap.value = map;
  }

  /** 重置统一设置选择(进入编辑/切换模式/取消时) */
  function resetUnifiedSelection() {
    unifiedMethod.value = '';
    unifiedChannelMchNo.value = '';
    unifiedCapability.value = '';
    unifiedEnvCapabilityMap.value = {};
  }

  /** 应用统一设置到全部环境与形态格子(METHOD/DIRECT 均按环境支持性过滤, 不支持所选项的渠道跳过不写入) */
  function applyUnifiedToAll() {
    if (editLevel.value === GW_LEVEL.METHOD) {
      // 请先选择支付方式
      if (!unifiedMethod.value) {
        message.warning($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedMethodRequired'));
        return;
      }
      const appliedEnvs: string[] = [];
      const skippedEnvs: string[] = [];
      for (const sc of GW_CLIENT_ENVS) {
        // 该环境渠道目录不含此支付方式时不写入, 保留该环境已有配置
        const supported = methodOptions(sc.provider).some((o) => o.value === unifiedMethod.value);
        if (!supported) {
          skippedEnvs.push(clientEnvLabel(sc.clientEnv));
          continue;
        }
        appliedEnvs.push(clientEnvLabel(sc.clientEnv));
        for (const pf of GW_PAY_FORMS) {
          getRow(sc.clientEnv, pf).method = unifiedMethod.value;
        }
      }
      if (appliedEnvs.length === 0) {
        // 各环境均不支持该支付方式, 未写入
        message.warning($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedNoneSupported'));
        return;
      }
      if (skippedEnvs.length > 0) {
        // 部分环境应用成功, 其余不支持该方式已跳过
        const envSeparator = $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedEnvSeparator');
        message.success(
          $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedAppliedPartial', {
            applied: appliedEnvs.join(envSeparator),
            skipped: skippedEnvs.join(envSeparator),
          }),
        );
        return;
      }
      // 已应用到全部环境, 可再单独调整
      message.success($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedAppliedAll'));
    } else {
      // 请先选择通道商户与支付能力
      if (!unifiedChannelMchNo.value || !unifiedCapability.value) {
        message.warning($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedMchCapabilityRequired'));
        return;
      }
      const appliedEnvs: string[] = [];
      const skippedEnvs: string[] = [];
      for (const sc of GW_CLIENT_ENVS) {
        // 该环境的能力候选先用所选商户+环境渠道加载好, 应用时逐格回填
        const envCaps = unifiedEnvCapabilityMap.value[sc.clientEnv] || [];
        // 通道商户与支付能力均须属于该环境候选, 否则跳过(支付时通道/能力与环境不匹配), 保留该环境已有配置
        const supported =
          channelMchOptions(sc.clientEnv, GW_PAY_FORM.H5).some((o) => o.value === unifiedChannelMchNo.value) &&
          envCaps.some((o) => o.value === unifiedCapability.value);
        if (!supported) {
          skippedEnvs.push(clientEnvLabel(sc.clientEnv));
          continue;
        }
        appliedEnvs.push(clientEnvLabel(sc.clientEnv));
        for (const pf of GW_PAY_FORMS) {
          const sd = getRow(sc.clientEnv, pf);
          sd.channelMchNo = unifiedChannelMchNo.value;
          sd.capability = unifiedCapability.value;
          capabilityMap.value = { ...capabilityMap.value, [rowKey(sc.clientEnv, pf)]: envCaps };
        }
      }
      if (appliedEnvs.length === 0) {
        // 各环境均不支持该通道商户或支付能力, 未写入
        message.warning($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedDirectNoneSupported'));
        return;
      }
      if (skippedEnvs.length > 0) {
        // 部分环境应用成功, 其余不支持该商户/能力已跳过
        const envSeparator = $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedEnvSeparator');
        message.success(
          $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedDirectAppliedPartial', {
            applied: appliedEnvs.join(envSeparator),
            skipped: skippedEnvs.join(envSeparator),
          }),
        );
        return;
      }
      // 已应用到全部环境, 可再单独调整
      message.success($t('payment.merchant.gatewayConfig.gatewayConfig.unifiedAppliedAll'));
    }
  }

  /**
   * DIRECT: 按商户+渠道列通道商户（不绑默认 JSAPI method，与路由直接指定一致）
   */
  async function loadChannelMchCandidates() {
    const map: Record<string, ChannelMchOption[]> = {};
    await Promise.all(
      GW_CLIENT_ENVS.map(async (sc) => {
        const { data } = await GatewayPayConfigApi.listDirectChannelMchCandidates({
          mchNo: mchNo.value,
          provider: sc.provider,
        });
        const list = data || [];
        // 同环境 H5/mini 共用同一批通道商户候选
        for (const pf of GW_PAY_FORMS) {
          map[rowKey(sc.clientEnv, pf)] = list;
        }
      }),
    );
    channelMchMap.value = map;
  }

  /**
   * DIRECT: 按通道商户+环境渠道列已挂载能力（含 H5/主扫），供 needOpenId 与真实能力对齐
   */
  async function loadCapabilityForRow(clientEnv: string, payForm: GwPayForm, channelMchNo: string) {
    const key = rowKey(clientEnv, payForm);
    if (!channelMchNo) {
      capabilityMap.value = { ...capabilityMap.value, [key]: [] };
      return;
    }
    const { data } = await GatewayPayConfigApi.listDirectCapabilityCandidates({
      channelMchNo,
      provider: providerOf(clientEnv),
    });
    capabilityMap.value = { ...capabilityMap.value, [key]: data || [] };
  }

  async function loadAppInfo() {
    if (!appId.value) return;
    // 后端按登录态商户上下文隔离，仅需 appId
    const { data } = await MchAppInfoApi.getByAppId(appId.value);
    appInfo.value = data || {};
  }

  async function loadConfig() {
    if (!appId.value) return;
    loading.value = true;
    try {
      const { data } = await GatewayPayConfigApi.getByAppId(appId.value);
      config.value = data || {};
      editLevel.value = (effectiveLevel.value as GwLevel) || GW_LEVEL.AUTO;
      initSceneForm();
      await Promise.all([loadMethodDirectory(), loadRouteHit(appId.value)]);
    } finally {
      loading.value = false;
    }
  }

  function handleBack() {
    router.push({
      path: '/mch/app/manage',
      query: { appId: appId.value },
    });
  }

  /** 跳转通道路由配置 */
  function goPayRoute() {
    router.push({
      path: '/mch/route',
      query: { appId: appId.value },
    });
  }

  async function startEdit() {
    editing.value = true;
    initSceneForm();
    resetUnifiedSelection();
    if (editLevel.value === GW_LEVEL.METHOD) {
      await loadMethodDirectory();
    } else if (editLevel.value === GW_LEVEL.DIRECT) {
      await loadChannelMchCandidates();
      for (const sc of GW_CLIENT_ENVS) {
        for (const pf of GW_PAY_FORMS) {
          const sd = getRow(sc.clientEnv, pf);
          if (sd.channelMchNo) {
            await loadCapabilityForRow(sc.clientEnv, pf, sd.channelMchNo);
          }
        }
      }
    }
  }

  /**
   * 收集 METHOD/DIRECT 已填写行(配多少存多少)
   * DIRECT 只填商户或只填能力视为不完整
   */
  function collectFilledClientEnvs(): GatewayPayClientEnvParam[] | null {
    if (editLevel.value === GW_LEVEL.AUTO) {
      return [];
    }
    const filled: GatewayPayClientEnvParam[] = [];
    for (const sc of GW_CLIENT_ENVS) {
      for (const pf of GW_PAY_FORMS) {
        const sd = getRow(sc.clientEnv, pf);
        if (editLevel.value === GW_LEVEL.METHOD) {
          if (sd.method) {
            // 只上送 METHOD 模式字段, 防止 DIRECT 残留的商户/能力随行落库
            filled.push({ clientEnv: sd.clientEnv, payForm: sd.payForm, method: sd.method });
          }
          continue;
        }
        const hasMch = !!sd.channelMchNo;
        const hasCap = !!sd.capability;
        if (!hasMch && !hasCap) {
          continue;
        }
        if (!hasMch || !hasCap) {
          message.error(
            $t('payment.merchant.gatewayConfig.gatewayConfig.partialRowIncomplete') +
              ': ' +
              clientEnvLabel(sc.clientEnv) +
              ' / ' +
              payFormLabel(pf),
          );
          return null;
        }
        // 只上送 DIRECT 模式字段, 防止 METHOD 残留的支付方式与能力组成矛盾配置(路由校验会拒绝)
        filled.push({
          clientEnv: sd.clientEnv,
          payForm: sd.payForm,
          channelMchNo: sd.channelMchNo,
          capability: sd.capability,
        });
      }
    }
    if (filled.length === 0) {
      message.error($t('payment.merchant.gatewayConfig.gatewayConfig.atLeastOneRequired'));
      return null;
    }
    return filled;
  }

  function save() {
    const clientEnvs = collectFilledClientEnvs();
    if (clientEnvs === null) {
      return;
    }

    confirm({
      content: $t('payment.merchant.gatewayConfig.gatewayConfig.saveConfirm'),
      async onOk() {
        await GatewayPayConfigApi.saveOrUpdate({
          mchNo: mchNo.value,
          appId: appId.value,
          level: editLevel.value,
          clientEnvs,
        });
        message.success($t('common.operationSuccess'));
        editing.value = false;
        await loadConfig();
      },
    });
  }

  function cancel() {
    editing.value = false;
    initSceneForm();
    editLevel.value = effectiveLevel.value as GwLevel;
    resetUnifiedSelection();
  }

  watch(editLevel, async (level, prev) => {
    if (!editing.value || level === prev) return;
    resetUnifiedSelection();
    if (level === GW_LEVEL.METHOD) {
      await loadMethodDirectory();
    } else if (level === GW_LEVEL.DIRECT) {
      await loadChannelMchCandidates();
    }
  });

  async function onChannelMchChange(clientEnv: string, payForm: GwPayForm, channelMchNo: any) {
    const sd = getRow(clientEnv, payForm);
    sd.channelMchNo = channelMchNo || '';
    sd.capability = '';
    if (channelMchNo) {
      await loadCapabilityForRow(clientEnv, payForm, channelMchNo);
    } else {
      const key = rowKey(clientEnv, payForm);
      capabilityMap.value = { ...capabilityMap.value, [key]: [] };
    }
  }

  onMounted(async () => {
    if (!routeContext.isValid.value) return;
    await loadAppInfo();
    await loadConfig();
  });
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeValid"
    :description="$t('payment.merchant.gatewayConfig.gatewayConfig.missingAppContext')"
    :back-text="$t('payment.merchant.workbench.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <PageShell
    v-else
    back
    :title="$t('payment.merchant.gatewayConfig.gatewayConfig.title')"
    :name="appInfo.appName || ''"
    :loading="loading || routeHitLoading"
    @back="handleBack"
  >
    <!-- 编辑操作：桌面在右上角常驻；移动端编辑态由底部固定操作栏承接；写操作需配置管理权限 -->
    <template #actions>
      <template v-if="!editing">
        <a-button v-if="hasPermission(PermCodes.Merchant.GatewayPayConfig.MANAGE)" type="primary" @click="startEdit">
          {{ $t('common.edit') }}
        </a-button>
      </template>
      <template v-else-if="!isMobile">
        <a-button v-if="hasPermission(PermCodes.Merchant.GatewayPayConfig.MANAGE)" type="primary" @click="save">
          {{ $t('common.save') }}
        </a-button>
        <a-button @click="cancel">{{ $t('common.cancel') }}</a-button>
      </template>
    </template>

    <!-- 配置模式切换：移动端纵向堆叠，桌面横排 -->
        <div class="mb-5 flex flex-col items-start gap-3 md:flex-row md:flex-wrap md:items-center">
          <span class="text-sm font-medium">{{
            $t('payment.merchant.gatewayConfig.gatewayConfig.editModeLabel')
          }}</span>
          <a-radio-group v-model:value="editLevel" button-style="solid" :disabled="!editing">
            <a-radio-button :value="GW_LEVEL.AUTO">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.modeAuto') }}
            </a-radio-button>
            <a-radio-button :value="GW_LEVEL.METHOD">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.modeMethod') }}
            </a-radio-button>
            <a-radio-button :value="GW_LEVEL.DIRECT">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.modeDirect') }}
            </a-radio-button>
          </a-radio-group>
          <a-tag v-if="isLevelActive && !editing" color="green">
            {{ $t('payment.merchant.gatewayConfig.gatewayConfig.levelActive') }}
          </a-tag>
        </div>

        <div class="mb-4">
          <a-alert :message="modeHint" type="info" show-icon />
        </div>

        <!-- 统一设置快捷区: METHOD/DIRECT 编辑态选值一键填充全部格子, 之后可逐格调整; AUTO 不显示 -->
        <div
          v-if="editing && editLevel !== GW_LEVEL.AUTO"
          class="mb-5 flex flex-col gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3 md:flex-row md:flex-wrap md:items-center"
        >
          <div class="flex shrink-0 flex-col">
            <!-- 统一设置 -->
            <span class="text-sm font-medium">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedLabel') }}
            </span>
            <!-- 选择后应用到全部环境, 可再单独调整 -->
            <span class="text-xs text-muted-foreground">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedHint') }}
            </span>
          </div>
          <div class="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
            <a-select
              v-if="editLevel === GW_LEVEL.METHOD"
              v-model:value="unifiedMethod"
              :options="unifiedMethodGroups"
              :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.methodPlaceholder')"
              allow-clear
              class="w-full md:w-56"
            />
            <template v-else>
              <ChannelMerchantSelect
                :value="unifiedChannelMchNo"
                :options="unifiedChannelMchOptions"
                :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.channelMerchantPlaceholder')"
                root-class-name="w-full md:w-56"
                @change="(val: any) => onUnifiedChannelMchChange(val)"
              />
              <a-select
                v-model:value="unifiedCapability"
                :options="unifiedCapabilityOptions"
                :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.capabilityPlaceholder')"
                :disabled="!unifiedChannelMchNo"
                allow-clear
                class="w-full md:w-48"
              />
            </template>
            <!-- 应用到全部 -->
            <a-button
              v-if="hasPermission(PermCodes.Merchant.GatewayPayConfig.MANAGE)"
              type="primary"
              @click="applyUnifiedToAll"
            >
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.unifiedApplyAll') }}
            </a-button>
          </div>
        </div>

        <!-- 路由模式与覆盖摘要：移动端纵向堆叠（缺口列表独占行可换行），桌面横排 -->
        <div
          v-if="showRoutePreview && !routeHitUnavailable"
          class="mb-5 flex flex-col items-start gap-1.5 text-sm md:flex-row md:flex-wrap md:items-center md:gap-3"
        >
          <span class="text-muted-foreground"
            >{{ $t('payment.merchant.gatewayConfig.gatewayConfig.currentRouteMode') }}:</span
          >
          <a-tag color="blue">{{ routeModeLabel }}</a-tag>
          <template v-if="routeCoverage">
            <span class="text-muted-foreground">
              {{
                $t('payment.merchant.gatewayConfig.gatewayConfig.routeCoverage', {
                  ok: routeCoverage.ok,
                  total: routeCoverage.total,
                })
              }}
            </span>
            <span v-if="routeCoverage.gapLabels.length > 0" class="w-full text-xs text-orange-500 md:w-auto">
              {{ $t('payment.merchant.gatewayConfig.gatewayConfig.routeGaps') }}:
              {{ routeCoverage.gapLabels.join(' · ') }}
            </span>
          </template>
          <a-button type="link" size="small" class="!px-1" @click="goPayRoute">
            {{ $t('payment.merchant.gatewayConfig.gatewayConfig.goPayRoute') }}
            <IconifyIcon icon="ant-design:right-outlined" class="inline" />
          </a-button>
        </div>

        <!-- 按打开环境分块；块内 H5/小程序单行；AUTO 同 method 合并 -->
        <!-- 桌面：多列 grid 矩阵 -->
        <div v-if="!isMobile" class="env-blocks">
          <div v-for="sc in GW_CLIENT_ENVS" :key="sc.clientEnv" class="env-block">
            <div class="env-block-title">{{ clientEnvLabel(sc.clientEnv) }}</div>

            <div class="env-table" :class="showRoutePreview ? 'cols-route' : 'cols-direct'">
              <div class="env-grid-header">
                <div>{{ $t('payment.merchant.gatewayConfig.gatewayConfig.payForm') }}</div>
                <div v-if="showRoutePreview">{{ $t('payment.merchant.gatewayConfig.gatewayConfig.method') }}</div>
                <div>{{ $t('payment.merchant.route.route.channelMerchant') }}</div>
                <div>{{ $t('payment.merchant.route.route.payCapability') }}</div>
              </div>

              <div v-for="drow in displayFormRows(sc.clientEnv)" :key="drow.key" class="env-grid-row">
                <!-- 形态：合并时展示 H5 + 小程序 -->
                <div class="form-tags">
                  <template v-if="drow.merged">
                    <a-tag color="blue" class="!m-0">{{ payFormLabel(GW_PAY_FORM.H5) }}</a-tag>
                    <span class="text-muted-foreground text-xs">/</span>
                    <a-tag color="purple" class="!m-0">{{ payFormLabel(GW_PAY_FORM.MINI) }}</a-tag>
                  </template>
                  <a-tag v-else :color="drow.primaryForm === GW_PAY_FORM.MINI ? 'purple' : 'blue'" class="!m-0">
                    {{ payFormLabel(drow.primaryForm) }}
                  </a-tag>
                </div>

                <!-- AUTO -->
                <template v-if="editLevel === GW_LEVEL.AUTO">
                  <div
                    class="cell-text"
                    :title="findMethodLabel(sc.provider, defaultMethodFor(sc.clientEnv, drow.primaryForm))"
                  >
                    {{ findMethodLabel(sc.provider, defaultMethodFor(sc.clientEnv, drow.primaryForm)) }}
                  </div>
                  <RouteHitPreviewBlock
                    :hit="previewRouteHit(sc.provider, defaultMethodFor(sc.clientEnv, drow.primaryForm))"
                    :empty-tone="emptyToneFor(sc.provider, sc.clientEnv, drow.primaryForm)"
                    i18n-prefix="payment.merchant.gatewayConfig.gatewayConfig"
                  />
                </template>

                <!-- METHOD：始终按 primaryForm 单行（未合并） -->
                <template v-else-if="editLevel === GW_LEVEL.METHOD">
                  <div>
                    <a-select
                      :value="getRow(sc.clientEnv, drow.primaryForm).method"
                      :options="methodOptions(sc.provider)"
                      :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.methodPlaceholder')"
                      :disabled="!editing"
                      allow-clear
                      class="w-full min-w-[160px]"
                      @change="(val: any) => (getRow(sc.clientEnv, drow.primaryForm).method = val || '')"
                    />
                  </div>
                  <RouteHitPreviewBlock
                    :hit="previewRouteHit(sc.provider, resolveMethodForRow(sc.clientEnv, drow.primaryForm))"
                    :empty-tone="emptyToneFor(sc.provider, sc.clientEnv, drow.primaryForm)"
                    i18n-prefix="payment.merchant.gatewayConfig.gatewayConfig"
                  />
                </template>

                <!-- DIRECT -->
                <template v-else>
                  <div>
                    <ChannelMerchantSelect
                      :value="getRow(sc.clientEnv, drow.primaryForm).channelMchNo"
                      :options="channelMchOptions(sc.clientEnv, drow.primaryForm)"
                      :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.channelMerchantPlaceholder')"
                      :disabled="!editing"
                      root-class-name="w-full min-w-[160px]"
                      @change="(val: any) => onChannelMchChange(sc.clientEnv, drow.primaryForm, val)"
                    />
                  </div>
                  <div>
                    <a-select
                      :value="getRow(sc.clientEnv, drow.primaryForm).capability"
                      :options="capabilityOptions(sc.clientEnv, drow.primaryForm)"
                      :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.capabilityPlaceholder')"
                      :disabled="!editing || !getRow(sc.clientEnv, drow.primaryForm).channelMchNo"
                      allow-clear
                      class="w-full min-w-[160px]"
                      @change="(val: any) => (getRow(sc.clientEnv, drow.primaryForm).capability = val)"
                    />
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- 移动端：AUTO 按环境折叠收纳，METHOD/DIRECT 平铺环境块，行改纵向堆叠卡片 -->
        <div v-else class="flex flex-col gap-3">
          <a-collapse v-if="editLevel === GW_LEVEL.AUTO" v-model:active-key="mobileAutoActiveKeys">
            <a-collapse-panel v-for="sc in GW_CLIENT_ENVS" :key="sc.clientEnv" :header="clientEnvLabel(sc.clientEnv)">
              <div class="flex flex-col gap-2">
                <div
                  v-for="drow in displayFormRows(sc.clientEnv)"
                  :key="drow.key"
                  class="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
                >
                  <!-- 形态：合并时展示 H5 + 小程序 -->
                  <div class="form-tags">
                    <template v-if="drow.merged">
                      <a-tag color="blue" class="!m-0">{{ payFormLabel(GW_PAY_FORM.H5) }}</a-tag>
                      <span class="text-muted-foreground text-xs">/</span>
                      <a-tag color="purple" class="!m-0">{{ payFormLabel(GW_PAY_FORM.MINI) }}</a-tag>
                    </template>
                    <a-tag v-else :color="drow.primaryForm === GW_PAY_FORM.MINI ? 'purple' : 'blue'" class="!m-0">
                      {{ payFormLabel(drow.primaryForm) }}
                    </a-tag>
                  </div>

                  <!-- AUTO：默认支付方式 + 路由命中预览 -->
                  <div>
                    <div class="mb-1 text-xs text-muted-foreground">
                      {{ $t('payment.merchant.gatewayConfig.gatewayConfig.method') }}
                    </div>
                    <div class="text-sm break-all">
                      {{ findMethodLabel(sc.provider, defaultMethodFor(sc.clientEnv, drow.primaryForm)) }}
                    </div>
                  </div>
                  <RouteHitPreviewBlock
                    :hit="previewRouteHit(sc.provider, defaultMethodFor(sc.clientEnv, drow.primaryForm))"
                    :empty-tone="emptyToneFor(sc.provider, sc.clientEnv, drow.primaryForm)"
                    i18n-prefix="payment.merchant.gatewayConfig.gatewayConfig"
                    :mobile-labels="routePreviewMobileLabels"
                  />
                </div>
              </div>
            </a-collapse-panel>
          </a-collapse>

          <template v-else>
            <div v-for="sc in GW_CLIENT_ENVS" :key="sc.clientEnv" class="env-block">
              <div class="env-block-title">{{ clientEnvLabel(sc.clientEnv) }}</div>
              <div class="flex flex-col gap-2">
                <div
                  v-for="drow in displayFormRows(sc.clientEnv)"
                  :key="drow.key"
                  class="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
                >
                  <!-- 形态：合并时展示 H5 + 小程序 -->
                  <div class="form-tags">
                    <template v-if="drow.merged">
                      <a-tag color="blue" class="!m-0">{{ payFormLabel(GW_PAY_FORM.H5) }}</a-tag>
                      <span class="text-muted-foreground text-xs">/</span>
                      <a-tag color="purple" class="!m-0">{{ payFormLabel(GW_PAY_FORM.MINI) }}</a-tag>
                    </template>
                    <a-tag v-else :color="drow.primaryForm === GW_PAY_FORM.MINI ? 'purple' : 'blue'" class="!m-0">
                      {{ payFormLabel(drow.primaryForm) }}
                    </a-tag>
                  </div>

                  <!-- METHOD -->
                  <template v-if="editLevel === GW_LEVEL.METHOD">
                    <div>
                      <div class="mb-1 text-xs text-muted-foreground">
                        {{ $t('payment.merchant.gatewayConfig.gatewayConfig.method') }}
                      </div>
                      <a-select
                        :value="getRow(sc.clientEnv, drow.primaryForm).method"
                        :options="methodOptions(sc.provider)"
                        :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.methodPlaceholder')"
                        :disabled="!editing"
                        allow-clear
                        class="w-full"
                        @change="(val: any) => (getRow(sc.clientEnv, drow.primaryForm).method = val || '')"
                      />
                    </div>
                    <RouteHitPreviewBlock
                      :hit="previewRouteHit(sc.provider, resolveMethodForRow(sc.clientEnv, drow.primaryForm))"
                      :empty-tone="emptyToneFor(sc.provider, sc.clientEnv, drow.primaryForm)"
                      i18n-prefix="payment.merchant.gatewayConfig.gatewayConfig"
                      :mobile-labels="routePreviewMobileLabels"
                    />
                  </template>

                  <!-- DIRECT -->
                  <template v-else>
                    <div>
                      <div class="mb-1 text-xs text-muted-foreground">
                        {{ $t('payment.merchant.route.route.channelMerchant') }}
                      </div>
                      <ChannelMerchantSelect
                        :value="getRow(sc.clientEnv, drow.primaryForm).channelMchNo"
                        :options="channelMchOptions(sc.clientEnv, drow.primaryForm)"
                        :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.channelMerchantPlaceholder')"
                        :disabled="!editing"
                        root-class-name="w-full"
                        @change="(val: any) => onChannelMchChange(sc.clientEnv, drow.primaryForm, val)"
                      />
                    </div>
                    <div>
                      <div class="mb-1 text-xs text-muted-foreground">
                        {{ $t('payment.merchant.route.route.payCapability') }}
                      </div>
                      <a-select
                        :value="getRow(sc.clientEnv, drow.primaryForm).capability"
                        :options="capabilityOptions(sc.clientEnv, drow.primaryForm)"
                        :placeholder="$t('payment.merchant.gatewayConfig.gatewayConfig.capabilityPlaceholder')"
                        :disabled="!editing || !getRow(sc.clientEnv, drow.primaryForm).channelMchNo"
                        allow-clear
                        class="w-full"
                        @change="(val: any) => (getRow(sc.clientEnv, drow.primaryForm).capability = val)"
                      />
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </template>
        </div>
    <!-- 移动端编辑态底部占位，防止内容被固定操作栏遮挡 -->
    <div v-if="isMobile && editing" class="h-20"></div>

    <!-- 移动端编辑态固定底部操作栏（拇指可达区）；必须留在 PageShell 内: 页面模板多根节点会让布局层 Transition 丢掉离场动画 -->
    <div
      v-if="isMobile && editing"
      class="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
    >
      <div class="flex gap-3">
        <a-button class="min-w-0 flex-1" @click="cancel">{{ $t('common.cancel') }}</a-button>
        <a-button
          v-if="hasPermission(PermCodes.Merchant.GatewayPayConfig.MANAGE)"
          class="min-w-0 flex-1"
          type="primary"
          @click="save"
        >
          {{ $t('common.save') }}
        </a-button>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
  .env-blocks {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .env-block {
    padding: 12px 14px 14px;
    background: hsl(var(--muted) / 0.3);
    border-radius: 12px;
  }

  .env-block-title {
    margin-bottom: 10px;
    font-size: 14px;
    font-weight: 600;
  }

  .env-table {
    min-width: 0;
    overflow-x: auto;
  }

  /* 形态 | 支付方式 | 通道商户 | 支付能力 */
  .env-table.cols-route .env-grid-header,
  .env-table.cols-route .env-grid-row {
    grid-template-columns: minmax(100px, 0.7fr) minmax(140px, 1fr) minmax(140px, 1.2fr) minmax(120px, 1fr);
  }

  /* 形态 | 通道商户 | 支付能力 */
  .env-table.cols-direct .env-grid-header,
  .env-table.cols-direct .env-grid-row {
    grid-template-columns: minmax(100px, 0.7fr) minmax(160px, 1.2fr) minmax(160px, 1.2fr);
  }

  .env-grid-header,
  .env-grid-row {
    display: grid;
    align-items: center;
    gap: 12px 16px;
  }

  .env-grid-header {
    padding: 0 10px 8px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
  }

  .env-grid-row {
    padding: 8px 10px;
    margin-bottom: 6px;
    background: hsl(var(--background));
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
  }

  .env-grid-row:last-child {
    margin-bottom: 0;
  }

  .form-tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }

  .cell-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }
</style>

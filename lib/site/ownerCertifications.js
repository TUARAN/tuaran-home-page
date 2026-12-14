/** 站长本人的职业认证。站点荣誉墙只收平台给站点的里程碑，不收这里的证书。 */

export const OWNER_CERTIFICATIONS = [
  {
    id: 'alibaba-cloud-acp-llm-2026-12-13',
    name: '阿里云 ACP · 大模型',
    org: 'Alibaba Cloud',
    note: '有效期至 2028 年 12 月 13 日',
    href: '/about#alibaba-cloud-acp-llm-2026-12-13',
    date: '2026-12-13',
    dateLabel: '2026年12月13日',
    summary: '通过阿里云 ACP（Alibaba Cloud Certified Professional）大模型认证，证书有效期至 2028 年 12 月 13 日。编号中间几位已隐藏。',
    image: '/certifications/alibaba-cloud-acp-llm-2026-12-13.jpg',
    imageWidth: 1024,
    imageHeight: 682,
    imageAlt: '阿里云 ACP 大模型认证证书，编号中间几位已隐藏',
  },
  {
    id: 'pmp-2025-03-15',
    name: 'PMP',
    org: 'Project Management Institute',
    note: '有效期至 2028 年 3 月 15 日',
    href: '/about#pmp-2025-03-15',
    date: '2025-03-15',
    dateLabel: '2025年3月15日',
    summary: '通过 PMI PMP 认证，证书有效期至 2028 年 3 月 15 日。证书编号中间几位和验证二维码已隐藏。',
    image: '/certifications/pmp-certificate.png',
    imageWidth: 1024,
    imageHeight: 791,
    imageAlt: 'PMI PMP 证书，编号中间几位与验证二维码已隐藏',
  },
  {
    id: 'alibaba-cloud-clouder-ecs-2023-03-02',
    name: '阿里云 Clouder · ECS 入门',
    org: 'Alibaba Cloud',
    note: '有效期至 2025 年 3 月 2 日',
    href: '/about#alibaba-cloud-clouder-ecs-2023-03-02',
    date: '2023-03-02',
    dateLabel: '2023年3月2日',
    summary: '取得阿里云 Apsara Clouder 专项技能认证，方向为云服务器 ECS 入门。证书载明有效期至 2025 年 3 月 2 日。编号中间几位已隐藏。',
    image: '/certifications/alibaba-cloud-clouder-ecs-2023-03.jpg',
    imageWidth: 1024,
    imageHeight: 683,
    imageAlt: '阿里云 Apsara Clouder 云服务器 ECS 入门认证证书，编号中间几位已隐藏',
  },
]

export function listOwnerCertificationsSorted() {
  return [...OWNER_CERTIFICATIONS].sort((left, right) => right.date.localeCompare(left.date))
}

/** 预览框跟最高的一张走，三列并排时图片区等高，证书本身不裁切。 */
export function ownerCertificationFrame(items = OWNER_CERTIFICATIONS) {
  return items.reduce((frame, item) => {
    if (!(item.imageWidth > 0) || !(item.imageHeight > 0)) return frame
    return item.imageHeight / item.imageWidth > frame.height / frame.width
      ? { width: item.imageWidth, height: item.imageHeight }
      : frame
  }, { width: 1024, height: 682 })
}

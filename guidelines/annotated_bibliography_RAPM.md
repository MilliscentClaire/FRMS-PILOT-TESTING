# Annotated Bibliography
## Module: Resource Allocation and Payment Management
### Facility Reservation and Event Approval System (F.R.E.A.S.)

---

> **Citation Format:** ACM Journal Style
> **Total Sources:** 20
> **Coverage:** Web-based resource allocation, payment management systems, facility management, billing, workflow automation, and management information systems.

---

## 1

**MARTINS, C.L., MOTA, C.M.M., AND COSTA, A.P.C.S. 2021.** Web-Based DSS for Resource Allocation in Higher Education Organizations. *International Journal of Decision Support System Technology* 13, 2 (Apr.–Jun. 2021), 1–18. https://doi.org/10.4018/IJDSST.2021040101

&nbsp;&nbsp;&nbsp;&nbsp;This study proposes a web-based Decision Support System (DSS) specifically designed to address the complex challenge of allocating scarce financial and physical resources across departments in higher education institutions. The authors employ Multiple Criteria Decision Aiding and Making (MCDA/M) methods, integrating them into a user-friendly online platform that supports decision-makers in comparing resource demands against available capacity. The paper walks through the full development lifecycle — from database design to user-interface prototyping — and validates the system through real institutional scenarios. For the FREAS Resource Allocation and Payment Management module, this article is directly applicable: it demonstrates how a web-based platform can systematize the allocation of limited facility resources (e.g., rooms, equipment) among competing requestors, a core function within the module. The multi-criteria decision framework presented could also inform automated prioritization of facility reservation requests based on urgency, purpose, and payment status.

---

## 2

**PANDEY, S., WU, L., GURU, S.M., AND BUYYA, R. 2010.** A Particle Swarm Optimization-Based Heuristic for Scheduling Workflow Applications in Cloud Computing Environments. In *Proceedings of the 24th IEEE International Conference on Advanced Information Networking and Applications (AINA 2010)*, IEEE, Perth, Australia, 400–407. https://doi.org/10.1109/AINA.2010.31

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents a Particle Swarm Optimization (PSO)-based heuristic algorithm designed to schedule workflow applications across cloud computing resources. The authors formulate resource scheduling as an optimization problem with the dual objectives of minimizing execution time (makespan) and reducing computational costs. The proposed algorithm is evaluated against best-effort and min-min scheduling baselines using scientific workflow benchmarks, demonstrating superior performance in both cost and time efficiency. The scheduling logic introduced here is directly relevant to the FREAS Resource Allocation module: just as cloud workflows compete for finite compute resources, facility reservation requests compete for limited physical spaces and equipment. The paper's framework for demand-driven, cost-aware task-to-resource assignment provides a computational model that can inform how FREAS prioritizes, queues, and resolves overlapping booking requests.

---

## 3

**DAHLBERG, T., GUO, J., AND ONDRUS, J. 2015.** A Critical Review of Mobile Payment Research. *Electronic Commerce Research and Applications* 14, 5 (Sep.–Oct. 2015), 265–284. https://doi.org/10.1016/j.elerap.2015.07.006

&nbsp;&nbsp;&nbsp;&nbsp;This comprehensive literature review synthesizes over a decade of academic research on mobile payment systems, analyzing 245 peer-reviewed articles published between 1999 and 2014. The authors systematically categorize findings by research theme — including consumer adoption, security concerns, interoperability, and ecosystem dynamics — and identify critical gaps that remain unresolved. They highlight that while technology maturity has advanced, payment adoption continues to lag due to trust deficits and fragmented provider ecosystems. This review is foundational for the FREAS Payment Management module, providing a rigorous theoretical backdrop for why an integrated, transparent payment system matters for institutional users. Specifically, the discussion on reducing payment friction and building transaction trust is directly applicable when designing the fee collection and billing workflow within FREAS.

---

## 4

**OZTURK, A.B. 2016.** Customer Acceptance of Cashless Payment Systems in the Hospitality Industry. *International Journal of Contemporary Hospitality Management* 28, 4 (2016), 801–817. https://doi.org/10.1108/IJCHM-02-2015-0073

&nbsp;&nbsp;&nbsp;&nbsp;This study investigates the factors that influence customers' willingness to adopt and use cashless payment technologies in hotel and hospitality service environments. Using the Technology Acceptance Model (TAM) as its theoretical lens, the author surveys 243 hotel guests and finds that perceived usefulness, ease of use, and security all significantly predict intention to use cashless systems. The research concludes that transparent fee structures and assured data security are critical adoption drivers. For FREAS, this is relevant because the system's Payment Management component handles fees associated with facility reservations — and the findings here suggest that providing clear payment summaries, confirmation receipts, and secure transaction records will increase willingness among university stakeholders (students, faculty) to comply with the payment process integrated into the reservation workflow.

---

## 5

**VAN DER AALST, W.M.P. 2013.** Business Process Management: A Comprehensive Survey. *ISRN Software Engineering* 2013, Article 507984. https://doi.org/10.1155/2013/507984

&nbsp;&nbsp;&nbsp;&nbsp;This landmark survey provides an extensive overview of Business Process Management (BPM) — the discipline concerned with the discovery, analysis, redesign, automation, and continuous monitoring of organizational workflows. Van der Aalst categorizes BPM into lifecycle phases (design, modeling, execution, monitoring, and analysis) and discusses how information systems support each phase. The survey covers process mining, workflow nets (Petri nets), and BPMN-based process automation. This article is highly relevant to the FREAS approval and payment workflow: the Resource Allocation and Payment Management module embodies a business process — from reservation request submission, through administrative review, to payment confirmation and facility release — and BPM concepts inform how this pipeline should be structured, monitored for bottlenecks, and optimized over time.

---

## 6

**MUSYAFFI, A.M., KHAIRUNNISA, H., AND RESPATI, D.K. 2022.** Understanding Digital Banking Adoption During Post-Coronavirus Pandemic: An Integration of Technology Readiness and Technology Acceptance Model. *TEM Journal* 11, 1 (Feb. 2022), 343–351. https://doi.org/10.18421/TEM111-43

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines how Indonesian millennials adopted digital banking and payment platforms during and after the COVID-19 pandemic. Integrating the Technology Readiness Index (TRI) with TAM, the authors survey 312 respondents and find that technology optimism and perceived usefulness are the strongest predictors of digital payment adoption. The study emphasizes that post-pandemic shifts have accelerated the normalization of online transactions in institutional settings. For the FREAS system, which operates in a university environment that increasingly demands digital-first services, this article underscores the importance of designing the payment component to be intuitive and trustworthy. It supports the decision to include digital payment tracking features in the system, as user acceptance is measurably higher when the interface is simple and the transaction outcome is transparent.

---

## 7

**BUYYA, R., YEO, C.S., VENUGOPAL, S., BROBERG, J., AND BRANDIC, I. 2009.** Cloud Computing and Emerging IT Platforms: Vision, Hype, and Reality for Delivering Computing as the 5th Utility. *Future Generation Computer Systems* 25, 6 (Jun. 2009), 599–616. https://doi.org/10.1016/j.future.2008.12.001

&nbsp;&nbsp;&nbsp;&nbsp;One of the most cited papers in computing history, this article lays out the foundational vision of cloud computing as a utility-based model where computing resources — including processing power, storage, and bandwidth — are provisioned on demand, measured, and billed like electricity. The authors articulate how market-oriented cloud architectures enable dynamic resource allocation, where supply meets demand through pricing and scheduling mechanisms. Although this paper predates modern web frameworks, its principles directly inform the FREAS module: the concept of resource-as-a-service (in FREAS, a facility as a service) with an associated cost, managed through a centralized allocation and billing system, mirrors the cloud utility paradigm. The paper validates the architecture of tracking resource usage and attaching payment obligations to confirmed reservations.

---

## 8

**BASWARAJU, S., KUMAR, A., KUMAR, I., AND VENKAT, V. 2020.** Implementation of Improved Billing System. *International Journal of Scientific Research in Computer Science, Engineering and Information Technology (IJSRCSEIT)* 6, 3 (May–Jun. 2020), 48–54. https://doi.org/10.32628/CSEIT2062168

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents the design and implementation of an improved automated billing system aimed at replacing manual invoice generation in service-based organizations. The authors describe the system's modular architecture: a customer/requestor module for logging service usage, a calculation engine that applies predefined fee structures, and an invoicing module that generates itemized billing statements. The system was tested in a small-scale services environment, with results showing a significant reduction in billing errors and processing time compared to manual methods. This directly supports the FREAS Payment Management module, where fees associated with facility use (e.g., rental rates per hour, equipment charges) must be calculated automatically upon booking confirmation, and payment receipts must be generated and tracked. The billing architecture described here provides a practical implementation reference.

---

## 9

**LIÉBANA-CABANILLAS, F., RAMOS DE LUNA, I., AND MONTORO-RÍOS, F. 2017.** Intention to Use New Mobile Payment Systems: A Comparative Analysis of SMS and NFC Payments. *Economic Research-Ekonomska Istraživanja* 30, 1 (2017), 892–910. https://doi.org/10.1080/1331677X.2017.1305784

&nbsp;&nbsp;&nbsp;&nbsp;This study comparatively analyzes two mobile payment technologies — Short Message Service (SMS)-based and Near Field Communication (NFC)-based payments — using structural equation modeling (SEM) on data from 623 Spanish users. The authors find that both technologies exhibit similar adoption patterns, with perceived ease of use and social influence as key predictors, but that NFC users place greater weight on perceived risk and security. For the FREAS Payment Management module, this article provides evidence that the choice of payment channel (manual submission, online transfer, or integrated gateway) meaningfully affects user behavior. It reinforces the need for FREAS to offer clear confirmation feedback, minimize perceived risk through visual trust signals, and ensure that payment status is communicated unambiguously within the reservation approval pipeline.

---

## 10

**KWAK, Y.H. AND ANBARI, F.T. 2009.** Availability, Affordability, Accessibility, and Acceptability Challenges in Managing Projects in Support of the Eight Millennium Development Goals. *Project Management Journal* 40, 2 (Jun. 2009), 4–19. https://doi.org/10.1002/pmj.20113

&nbsp;&nbsp;&nbsp;&nbsp;This research identifies and analyzes the four "A" challenges — Availability, Affordability, Accessibility, and Acceptability — that commonly constrain the allocation of resources in project-based organizational settings. The authors examine how these constraints interact when distributing limited physical, financial, and human resources across multiple concurrent demands. They conclude that effective resource allocation systems must be transparent, equitable, and adaptive to changing priorities. This framework directly applies to the FREAS Resource Allocation module: facility resources (rooms, laboratories, auditoriums) are finite and must be distributed across student organizations, faculty departments, and administrative events. The four-A model provides a structured rubric for validating whether FREAS's allocation logic correctly accounts for resource scarcity, fee affordability, system accessibility, and stakeholder acceptability.

---

## 11

**STAMENOVA, S. 2023.** Web-Based Application for Human Resource Management and Evaluation in Software Companies. *HR and Technologies Journal*, Creative Space Association, 2 (2023), 73–89. ISSN: 2738-8719. Available: https://cspace-ngo.com

&nbsp;&nbsp;&nbsp;&nbsp;This paper details the end-to-end design and development of a web-based personnel management and evaluation platform tailored for software development companies. The author addresses the specific challenges of replacing fragmented, spreadsheet-based HR processes with a centralized web interface that tracks employee roles, allocates work assignments, evaluates performance, and manages payroll records. The system was built using modern web frameworks and implemented role-based access control to differentiate administrator, manager, and employee views. The article is relevant to FREAS because it mirrors the system's multi-role architecture — where Students, Faculty/Staff, and Admin users each interact with the resource allocation and payment workflows differently. The role-differentiated access design patterns described here align directly with FREAS's need to expose payment management tools only to authorized administrators while allowing requestors to view their own billing status.

---

## 12

**FERRAIOLO, D.F., SANDHU, R., GAVRILA, S., KUHN, D.R., AND CHANDRAMOULI, R. 2001.** Proposed NIST Standard for Role-Based Access Control. *ACM Transactions on Information and System Security (TISSEC)* 4, 3 (Aug. 2001), 224–274. https://doi.org/10.1145/501978.501980

&nbsp;&nbsp;&nbsp;&nbsp;This seminal paper formally defines and proposes the NIST standard for Role-Based Access Control (RBAC), a security model in which permissions to access system resources are assigned to roles rather than directly to individual users. The authors define three reference models — flat RBAC, hierarchical RBAC, and constrained RBAC — and specify formal mathematical definitions for users, roles, permissions, and session management. The standard has since become the foundation of most enterprise access control implementations. For FREAS, RBAC is critical to the Resource Allocation and Payment Management module: different user roles (Student Requestor, Faculty In-Charge, Admin, Finance Officer) must have distinctly scoped access to reservation details, payment records, and allocation decisions. This paper provides the theoretical justification and formal model for FREAS's access control design.

---

## 13

**ALDAMMAGH, Z., ABDELJABER, O., AND ABUALFALAYEH, G. 2021.** Enriching the Adoption of Mobile Banking: Integrating Technology Acceptance Model with Perceived Risk and Trust. *International Journal of Data and Network Science* 5, 4 (2021), 681–690. https://doi.org/10.5267/j.ijdns.2021.8.001

&nbsp;&nbsp;&nbsp;&nbsp;This study extends the classic Technology Acceptance Model (TAM) by incorporating perceived risk and institutional trust as additional constructs to better explain mobile banking adoption behavior. Using partial least squares structural equation modeling (PLS-SEM) on data from 312 Jordanian bank customers, the authors confirm that trust and security perception significantly mediate the relationship between system quality and actual usage. The findings emphasize that users who perceive a payment system as trustworthy and low-risk are substantially more likely to complete transactions consistently. For the FREAS Payment Management module, this study highlights the importance of implementing visible trust signals — such as transaction confirmation emails, payment history logs, and secure data handling notices — to ensure that stakeholders trust the system enough to complete required payments as part of the facility reservation process.

---

## 14

**SINGH, N. AND SINHA, N. 2020.** How Perceived Trust Mediates Merchant's Intention to Use a Mobile Wallet Technology. *Journal of Retailing and Consumer Services* 52 (Jan. 2020), 101894. https://doi.org/10.1016/j.jretconser.2019.101894

&nbsp;&nbsp;&nbsp;&nbsp;Focusing on the merchant side of digital payment adoption, this study investigates how trust in mobile wallet platforms shapes small-business merchants' behavioral intention to adopt such systems. Using a survey of 264 merchants in India, the authors find that trust significantly mediates the effects of perceived usefulness and ease of use on adoption intention — suggesting that technology alone is insufficient; systemic trustworthiness must be established before payment integration succeeds. Although FREAS is not a commercial retail system, this finding is equally applicable to the university setting: faculty and student requestors must trust that the payment records in FREAS accurately reflect their submissions and that no charges will appear incorrectly on their accounts. Designing the module with tamper-evident payment logs and clear receipt trails directly responds to the trust-mediation effect described in this paper.

---

## 15

**SANTHOSH, V., GOKULAKRISHNAN, D., PURUSHOTHAMAN, S., AND SUGANTHI, S.U. 2024.** An Automated Billing System for Smart Shopping Using Internet of Things. *International Research Journal on Advanced Engineering Hub (IRJAEH)* 2, 4 (Apr. 2024), 1026–1031. https://doi.org/10.47392/IRJAEH.2024.0137

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents an IoT-driven automated billing system that uses RFID tags and weight sensors to identify items and generate real-time invoices without cashier intervention. The system architecture includes a backend web application that aggregates item data, applies applicable pricing rules (including discounts and taxes), generates digital billing statements, and integrates with a payment gateway for finalization. The authors validate the system's performance in a prototype supermarket setting and report zero billing errors across test scenarios. The billing pipeline described — from usage/consumption detection to invoice generation to payment confirmation — closely parallels the FREAS payment workflow, where facility usage (confirmed reservations) triggers automatic fee calculation, invoice generation, and payment status tracking. The modular billing engine architecture proposed is a useful implementation template for the FREAS Payment Management component.

---

## 16

**LAUDON, K.C. AND LAUDON, J.P. 2020.** *Management Information Systems: Managing the Digital Firm*, 16th ed. Pearson Education, Upper Saddle River, NJ. ISBN: 978-0-13-519179-8.

&nbsp;&nbsp;&nbsp;&nbsp;This widely adopted textbook provides a comprehensive treatment of Management Information Systems (MIS), covering how organizations leverage information technology to support operations, decision-making, and strategic management. Key chapters relevant to FREAS include discussions on transaction processing systems (TPS), which handle the daily recording of organizational transactions (such as booking a facility and logging payment); enterprise systems that integrate cross-functional business processes; and database management systems. The book also covers systems analysis and design methodologies. For the FREAS Resource Allocation and Payment Management module, this text establishes the conceptual framework for why an integrated information system — rather than isolated manual ledgers — is necessary for efficient allocation tracking and payment reconciliation. The TPS model described directly maps to the module's core function of recording, processing, and reporting reservation and payment transactions.

---

## 17

**ALI, I.M., MOHD NAWI, M.N., NGAH ABDUL WAHAB, S., BAHARUDDIN, M.N., AND MASNAN, A. 2023.** Facilities Management Digitalisation Model: A Systematic Literature Review. *International Journal of Academic Research in Business and Social Sciences* 13, 3 (Mar. 2023), 796–816. https://doi.org/10.6007/IJARBSS/v13-i3/16354

&nbsp;&nbsp;&nbsp;&nbsp;This systematic literature review synthesizes 87 peer-reviewed articles published from 2013 to 2022 on the digital transformation of facilities management (FM). The authors identify key digital tools adopted in FM — including computer-aided FM (CAFM) systems, Building Information Modeling (BIM)-integrated platforms, and IoT-enabled asset tracking — and map these against FM process categories: space management, maintenance scheduling, resource allocation, and financial reporting. The review concludes that digitalization significantly improves resource utilization accuracy and reduces administrative overhead. The FREAS system is itself a facilities management digitalization effort: it replaces paper-based venue booking and manual payment tracking with an integrated digital workflow. This article provides both a theoretical framework and a practical benchmark for assessing how well the Resource Allocation and Payment Management module aligns with the broader FM digitalization landscape.

---

## 18

**ZHANG, Q., CHENG, L., AND BOUTABA, R. 2010.** Cloud Computing: State-of-the-Art and Research Challenges. *Journal of Internet Services and Applications* 1, 1 (May 2010), 7–18. https://doi.org/10.1007/s13174-010-0007-6

&nbsp;&nbsp;&nbsp;&nbsp;This foundational paper surveys the state of cloud computing, focusing on the architectural components — virtualization, resource management, service models (IaaS, PaaS, SaaS) — and the research challenges associated with each. The authors pay particular attention to resource scheduling and allocation, identifying problems such as workload heterogeneity, dynamic demand fluctuations, and the need for SLA-compliant service delivery. They propose research directions for adaptive resource provisioning and usage-based billing. While framed in a cloud infrastructure context, the resource scheduling and metered billing concepts presented here are directly transferable to FREAS. The module must similarly manage fluctuating demand for a finite set of physical resources (facilities and equipment), apply structured pricing to confirmed allocations, and produce usage-based billing records — all of which parallel the cloud resource management model described in this paper.

---

## 19

**ALDAIRI, A. AND TAWALBEH, L. 2017.** Cyber Security Attacks on Smart Cities and Associated Mobile Technologies. *Procedia Computer Science* 109 (2017), 1086–1091. https://doi.org/10.1016/j.procs.2017.05.391

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines cybersecurity vulnerabilities inherent in smart city systems — particularly those involving financial transactions and resource management platforms accessible via mobile devices. The authors categorize attack vectors including data interception, unauthorized access, and transaction spoofing, and propose a layered security model combining authentication controls, encryption, and audit logging to safeguard smart platform operations. Although focused on smart city infrastructure, the security challenges discussed are highly relevant to the FREAS Payment Management module: financial data related to facility usage fees, payment confirmations, and user billing records are sensitive assets that require the same layered protection. This article informs the need for encrypted data handling, secure session management, and complete audit trails within FREAS to prevent unauthorized manipulation of payment records or allocation decisions.

---

## 20

**ELISA, N., YANG, L., CHAO, F., AND QU, Y. 2018.** A Framework of Blockchain-Based Secure and Privacy-Preserving E-Government System. *Wireless Networks* (2018). https://doi.org/10.1007/s11276-018-1883-0 *(Published ahead of print; print issue 2020.)*

&nbsp;&nbsp;&nbsp;&nbsp;This paper proposes a blockchain-based framework for securing e-government transactions, including public service payments, resource request approvals, and identity-verified access to government systems. The authors demonstrate how the immutability and transparency of distributed ledger technology can prevent data tampering, ensure accountability in approval workflows, and maintain verifiable payment audit trails. A prototype system is evaluated against conventional database approaches, showing superior auditability and resistance to unauthorized data modification. The relevance to FREAS lies in the parallel between e-government service workflows and university administrative processes: both involve multi-stakeholder approval chains, payment processing, and the critical need for tamper-proof records. The paper's emphasis on transparent, auditable transaction logs provides strong justification for incorporating immutable payment and allocation records into the FREAS Payment Management module.

---

*Bibliography compiled for the Resource Allocation and Payment Management module of F.R.E.A.S.-UNC. All sources were retrieved from or are indexed on Google Scholar, ResearchGate, Academia.edu, and related academic databases. Citations follow ACM Journal reference formatting.*

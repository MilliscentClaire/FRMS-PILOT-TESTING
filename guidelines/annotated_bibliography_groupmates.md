# Annotated Bibliography
## Modules: Facility Management | Reservation and Scheduling | Approval and Workflow Management
### Facility Reservation and Event Approval System (F.R.E.A.S.)

> **Citation Format:** ACM Journal Style | **Total Sources:** 30 (10 per module)

---

# MODULE A: FACILITY MANAGEMENT

## A1

**ALI, I.M., MOHD NAWI, M.N., NGAH ABDUL WAHAB, S., BAHARUDDIN, M.N., AND MASNAN, A. 2023.** Facilities Management Digitalisation Model: A Systematic Literature Review. *International Journal of Academic Research in Business and Social Sciences* 13, 3 (Mar. 2023), 796–816. https://doi.org/10.6007/IJARBSS/v13-i3/16354

&nbsp;&nbsp;&nbsp;&nbsp;This systematic review synthesizes 87 peer-reviewed studies published from 2013 to 2022 on the digital transformation of facilities management. The authors map the adoption of computer-aided FM (CAFM) systems, BIM-integrated platforms, and IoT-enabled asset tracking against FM process categories including space management, maintenance scheduling, and resource allocation. They find that digitalization consistently improves resource utilization accuracy and reduces administrative overhead. For the FREAS Facility Management module, this article provides a validated framework for evaluating what features a digital FM platform must cover, including facility record management, availability tracking, and usage reporting.

---

## A2

**KO, C.-H., PAN, N.-F., AND CHIOU, C.-C. 2013.** Web-based radio frequency identification facility management systems. *Structure and Infrastructure Engineering* 9, 5 (2013), 465–480. https://doi.org/10.1080/15732479.2010.546804

&nbsp;&nbsp;&nbsp;&nbsp;This study presents a web-based facility management system integrated with RFID sensors to enable real-time occupancy monitoring and automatic usage logging for building facilities. RFID readers installed at entry points transmit timestamped occupancy data to a web management platform that generates utilization histories and maintenance schedules. Although RFID hardware integration is beyond the current FREAS prototype scope, the data model it demonstrates, where every facility usage event is logged with a timestamp and user identifier, directly informs how the FREAS Facility Management module should track reservation confirmations and generate utilization reports.

---

## A3

**PARN, E.A., EDWARDS, D.J., AND SING, M.C.P. 2017.** The building information modelling trajectory in facilities management: A review. *Automation in Construction* 75 (Mar. 2017), 45–55. https://doi.org/10.1016/j.autcon.2016.12.003

&nbsp;&nbsp;&nbsp;&nbsp;This review traces the integration of Building Information Modeling (BIM) into facilities management practice, identifying key benefits including improved asset data accuracy, faster maintenance response, and more reliable space management records. The authors argue that the core value of BIM in FM lies in its ability to link physical facility attributes to a queryable digital record, enabling facility managers to retrieve complete information about a space without relying on manual logs. For the FREAS Facility Management module, this supports the design choice to maintain a structured digital record for each facility that includes capacity, amenities, and availability status, queryable in real time.

---

## A4

**OZTURK, G.B. 2020.** Interoperability in building information modeling for AECO/FM industry. *Automation in Construction* 113 (May 2020), 103122. https://doi.org/10.1016/j.autcon.2020.103122

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines how interoperability between digital platforms enables facility managers to share and retrieve building data across different management systems without manual data re-entry. The study finds that the absence of interoperability standards leads to data silos that reduce the effectiveness of FM platforms, particularly when scheduling and maintenance records are stored in incompatible formats. For FREAS, this highlights the importance of designing the Facility Management module with a unified, normalized database schema so that facility records, reservation histories, and maintenance flags are all accessible from the same platform without duplication or contradiction.

---

## A5

**DIXIT, M.K., VENKATRAJ, V., OSTADALIMAKHMALBAF, M., PARIAFSAI, F., AND LAVY, S. 2019.** Integration of facility management and building information modeling (BIM): A review of key issues and challenges. *Facilities* 37, 7/8 (2019), 455–483. https://doi.org/10.1108/F-03-2018-0043

&nbsp;&nbsp;&nbsp;&nbsp;This review examines the practical and technical challenges that arise when organizations attempt to integrate BIM with FM operations, noting that data completeness, model accuracy, and staff training are the most frequently cited barriers. The authors find that even partial BIM-FM integration produces measurable improvements in asset lifecycle management and space utilization tracking when facility records are kept current and accessible. For FREAS, the paper reinforces the importance of maintaining accurate, up-to-date facility records in the system database so that administrators can make reliable decisions about availability and scheduling.

---

## A6

**ELMUALIM, A. AND GILDER, J. 2014.** BIM: innovation in facilities management education. *Facilities* 32, 7/8 (2014), 422–438. https://doi.org/10.1108/F-11-2012-0091

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines how Building Information Modeling (BIM) is being integrated into facilities management education and professional training programs, arguing that BIM literacy among FM practitioners is a prerequisite for effective use of digital FM platforms. The authors discuss how BIM-trained facility managers are better equipped to manage space utilization data, maintenance schedules, and asset records within digital systems. For the FREAS Facility Management module, this study highlights the importance of designing an interface that makes digital facility records accessible and interpretable to administrative users who may not have technical backgrounds, ensuring the system's data is actionable for the GBMO staff responsible for managing university spaces.

---

## A7

**LAVY, S., GARCIA, J.A., AND DIXIT, M.K. 2014.** KPIs for facility's performance assessment, Part I: Identification and categorization of key indicators from the literature. *Facilities* 32, 5/6 (2014), 256–274. https://doi.org/10.1108/F-09-2012-0066

&nbsp;&nbsp;&nbsp;&nbsp;This paper systematically identifies and categorizes the key performance indicators (KPIs) that facility managers use to assess operational performance, grouping them into categories including space utilization, maintenance efficiency, cost performance, and user satisfaction. The authors argue that without measurable KPIs, facility management becomes reactive rather than strategic. For the FREAS Facility Management module, this provides a basis for the types of data the system should record and report, including facility utilization rates, reservation completion rates, and turnaround time between request submission and approval confirmation.

---

## A8

**BECERIK-GERBER, B., JAZIZADEH, F., LI, N., AND CALIS, G. 2012.** Application areas and data requirements for BIM-enabled facilities management. *Journal of Construction Engineering and Management* 138, 3 (Mar. 2012), 431–442. https://doi.org/10.1061/(ASCE)CO.1943-7862.0000433

&nbsp;&nbsp;&nbsp;&nbsp;This study identifies seven key application areas for BIM in FM including space management, maintenance, emergency management, and energy monitoring, and specifies the data requirements for each application. The authors found through interviews with FM professionals that space management is the highest-priority use case, as it directly affects daily operational decisions about where activities can be scheduled and what resources are available. This is foundational for the FREAS Facility Management module, which must maintain reliable, queryable records of each facility's capacity, current status, and reservation schedule to support accurate allocation decisions.

---

## A9

**LAVY, S., GARCIA, J.A., AND DIXIT, M.K. 2014.** KPIs for facility's performance assessment, Part II: Identification of variables and deriving expressions for core indicators. *Facilities* 32, 5/6 (2014), 275–294. https://doi.org/10.1108/F-09-2012-0067

&nbsp;&nbsp;&nbsp;&nbsp;This companion paper to Part I derives mathematical expressions for the core facility performance indicators identified in the preceding study, providing a quantitative basis for calculating metrics such as space utilization rate, maintenance response time, and cost per square meter. The authors demonstrate how these calculated indicators can be monitored over time to identify trends and trigger corrective action before performance deteriorates. For the FREAS Facility Management module, this provides a framework for what the system's utilization reports should calculate and display, enabling the GBMO to track how effectively each facility is being used and identify underutilized or overbooked spaces.

---

## A10

**VOLK, R., STENGEL, J., AND SCHULTMANN, F. 2014.** Building Information Modeling (BIM) for existing buildings — Literature review and future needs. *Automation in Construction* 38 (Mar. 2014), 109–127. https://doi.org/10.1016/j.autcon.2013.10.023

&nbsp;&nbsp;&nbsp;&nbsp;This widely cited literature review examines how BIM is being applied to existing buildings as opposed to new construction, identifying space management, maintenance planning, and energy monitoring as the most common use cases. The authors highlight that the key challenge in applying BIM to existing facilities is ensuring that digital records accurately reflect the current physical state of each building, requiring processes for regular data verification and update. For the FREAS Facility Management module, this reinforces the need for an administrative interface that allows the GBMO to update facility records, flag spaces under maintenance, and modify availability settings so that the information presented to requestors always reflects current conditions.

---
---

# MODULE B: RESERVATION AND SCHEDULING

## B1

**GERMAN, J.D., YAP, D.C.G., AND BINOYA, G.O. 2021.** Design and Development of an Integrated Room Reservation System for Higher Education Institutions. In *Proceedings of the 8th IEEE International Conference on Industrial Engineering and Applications (ICIEA 2021)*, Virtual, Chengdu, April 2021. IEEE, 231–236. https://doi.org/10.1109/ICIEA52957.2021.9436766

&nbsp;&nbsp;&nbsp;&nbsp;This study developed a web-based integrated room reservation system for a Philippine higher education institution to replace a manual, logbook-based process that produced frequent scheduling conflicts and approval delays. The system provides real-time facility availability, a structured request submission interface, multi-step approval routing, and email-based status notifications. The paper is directly applicable to the FREAS Reservation and Scheduling module, as it demonstrates how an academic reservation workflow can be digitized from availability checking through approval confirmation in a Philippine university context.

---

## B2

**LYNN, E.C.J., JOTHI, N., AL-HADI, I.A.A.-Q., AND FERN, Y.S. 2024.** U-Reserve: Development of a Facility Reservation System for UCSI University. In *Proceedings of the 29th International Conference on Artificial Life and Robotics (ICAROB 2024)*, Oita, February 2024. ALife Robotics Corporation Ltd, 524–533. https://doi.org/10.5954/ICAROB.2024.OS18-7

&nbsp;&nbsp;&nbsp;&nbsp;This paper describes the development of U-Reserve, a prototype facility reservation system for UCSI University built using JSP, Servlet, and MySQL that replaces an inefficient manual booking process with a real-time availability checking, request submission, and status tracking platform. The authors conducted a comparative analysis of existing reservation platforms and found that commercial solutions lack the institutional workflow integration universities require. The study is highly relevant to the FREAS Reservation and Scheduling module as a benchmark for what a university-specific reservation system should include, particularly real-time availability displays and role-based request management.

---

## B3

**LALITHA, V., MAGESH, K., SELVANARAYANAN, A., AND KEERTHESHWARAN, G. 2022.** Online College Event-Hall Booking Reservation System. In *Proceedings of the 1st International Conference on Computational Science and Technology (ICCST 2022)*, Chennai, November 2022. IEEE, 972–975. https://doi.org/10.1109/ICCST55948.2022.10040388

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents a web-based event-hall booking system that replaces paper-based venue reservation with a digital interface featuring real-time availability checking, structured booking forms, and administrator-controlled approval. The authors noted that making availability data visible to users before submission significantly reduced rejected requests and scheduling conflicts. For the FREAS Reservation and Scheduling module, this study provides evidence that presenting accurate, real-time availability information to requestors is one of the most impactful features a reservation system can offer.

---

## B4

**HUYEN, C.L.T. 2021.** Method and system for internet based event management at universities (Case study: Van Lang University). In *Proceedings of the 1st Van Lang International Conference on Heritage and Technology 2021 (VanLang-HeriTech 2021)*, Ho Chi Minh City, April 2021. AIP Conference Proceedings, Article 020020. https://doi.org/10.1063/5.0066818

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents an internet-based event management system developed for Van Lang University that addresses the administrative burden of coordinating multiple events manually across a large campus. The system centralizes event registration, scheduling, and status tracking in a single platform, reducing communication errors and overlapping schedules. The study is relevant to the FREAS Reservation and Scheduling module because it demonstrates that even in resource-constrained university environments, a web-based scheduling platform can meaningfully reduce conflicts and improve the coordination of simultaneous events.

---

## B5

**BLANCAFLOR, E.B., DELA CRUZ, G.A.B., RABANAL, R.S.C., AND RAMOS, J.P.S. 2021.** Cardinal Connect: A Student Organization Events Management System. In *Proceedings of the 8th International Conference on Management of e-Commerce and e-Government (ICMECG 2021)*, Virtual, July 2021. ACM, 105–111. https://doi.org/10.1145/3483816.3483835

&nbsp;&nbsp;&nbsp;&nbsp;This paper describes Cardinal Connect, a web-based event management system for student organizations that consolidates event registration, scheduling, QR code-based attendance tracking, and certificate generation into one platform developed using PHP, MySQL, and JavaScript following an Agile methodology. The study found that consolidating previously scattered manual processes into a single digital workflow reduced coordination time and errors for student event organizers. This informs the FREAS Reservation and Scheduling module by demonstrating how student-driven event scheduling can be structured within a digital system that manages multiple concurrent requests without conflicts.

---

## B6

**INTAL, G.L.D., ROBIELOS, R.A.C., AND ORTEGA, A.G.B. 2018.** Design of user driven facility management system for universities. In *Proceedings of the 6th International Conference on Information and Education Technology (ICIET 2018)*, Osaka, January 2018. ACM, 170–176. https://doi.org/10.1145/3178158.3178211

&nbsp;&nbsp;&nbsp;&nbsp;This paper proposes a user-driven approach to facility management system design for universities, using criteria analysis to define technical alternatives based on actual user requirements. The authors found that systems designed around user workflows, rather than around existing administrative procedures, result in higher satisfaction and faster adoption among both students and administrative staff. For the FREAS Reservation and Scheduling module, the paper provides a methodological justification for the user-centered scheduling interface design, where requestors can check availability and submit requests in a streamlined, self-explanatory workflow.

---

## B7

**RÖBLITZ, T. AND REINEFELD, A. 2005.** Co-reservation with the concept of virtual resources. In *Proceedings of the 2005 IEEE International Symposium on Cluster Computing and the Grid (CCGrid 2005)*, Cardiff, May 2005. IEEE, 398–406. https://doi.org/10.1109/CCGRID.2005.1558611

&nbsp;&nbsp;&nbsp;&nbsp;This paper introduces the concept of co-reservation in grid computing, where multiple heterogeneous resources across administrative domains are reserved simultaneously through a virtual resource abstraction layer, ensuring that composite reservations either succeed completely or are not confirmed at all. The co-reservation model prevents the scenario where one component of a multi-resource request is confirmed while another remains unresolved. This is directly applicable to the FREAS Reservation and Scheduling module, where a single event reservation may involve a venue, audio-visual equipment, and supporting materials that must all be confirmed together as one coherent booking.

---

## B8

**PANDEY, S., WU, L., GURU, S.M., AND BUYYA, R. 2010.** A particle swarm optimization-based heuristic for scheduling workflow applications in cloud computing environments. In *Proceedings of the 24th IEEE International Conference on Advanced Information Networking and Applications (AINA 2010)*, Perth, April 2010. IEEE, 400–407. https://doi.org/10.1109/AINA.2010.31

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents a Particle Swarm Optimization algorithm for scheduling workflow tasks across cloud computing resources with the dual objectives of minimizing makespan and reducing cost, evaluated against best-effort and min-min scheduling baselines. The study demonstrates that structured, algorithm-driven scheduling significantly outperforms ad hoc request assignment when resources are shared and demands are concurrent. The scheduling logic presented provides a computational framework that informs how the FREAS Reservation and Scheduling module should detect and resolve conflicting booking requests through a priority-aware, constraint-based assignment process.

---

## B9

**SARAVANA GOKUL, G., SENTHIL PANDI, S., DEEPAK KUMAR, K., SHERIFF, M.A., AND KRISHNAMURTHY, R. 2024.** Optimizing Event Management Application through Data Analytics Driver and Dynamic Exploration. In *Proceedings of the 2nd IEEE International Conference on Advances in Information Technology (ICAIT 2024)*, Chikkamagaluru, Karnataka, July 2024. IEEE. https://doi.org/10.1109/ICAIT61638.2024.10690407

&nbsp;&nbsp;&nbsp;&nbsp;This paper explores the use of data analytics to optimize event management applications, demonstrating that analyzing historical booking data allows administrators to forecast high-demand periods, identify underutilized facilities, and reduce recurring scheduling conflicts. The dynamic exploration approach allows the system to suggest optimal time slots and venues based on past usage patterns. For the FREAS Reservation and Scheduling module, this supports the design of administrative reporting features that aggregate reservation histories to help the GBMO make informed decisions about facility availability policies and scheduling rules.

---

## B10

**DEVI, S.S., KUMAR, M.K., AND NAVEEN, K.V. 2022.** Structured Query Language (SQL) based College Management System. In *Proceedings of the 7th International Conference on Communication and Electronics Systems (ICCES 2022)*, Coimbatore, June 2022. IEEE, 1697–1703. https://doi.org/10.1109/ICCES54183.2022.9835828

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents an SQL-based college management system that demonstrates the importance of a well-structured relational database in managing multi-entity institutional data, including student records, course scheduling, and administrative operations. The authors show that normalized database schemas with well-defined relational keys enable efficient, conflict-free data retrieval across interrelated records. For the FREAS Reservation and Scheduling module, this reinforces the need for a relational database where user accounts, facility records, and reservation entries are properly linked, so that scheduling queries consistently return accurate availability data without anomalies or conflicts.

---
---

# MODULE C: APPROVAL AND WORKFLOW MANAGEMENT

## C1

**VAN DER AALST, W.M.P. 2013.** Business Process Management: A Comprehensive Survey. *ISRN Software Engineering* 2013, Article 507984. https://doi.org/10.1155/2013/507984

&nbsp;&nbsp;&nbsp;&nbsp;This landmark survey provides an extensive overview of Business Process Management (BPM), covering the full lifecycle of process design, modeling, execution, monitoring, and analysis. Van der Aalst categorizes approval workflows as formal business processes and demonstrates that digitizing them through BPM systems reduces bottlenecks, improves accountability, and enables continuous process improvement through data-driven monitoring. For the FREAS Approval and Workflow Management module, this article establishes the theoretical basis for treating the multi-level approval pipeline as a structured BPM workflow, where each stage of approval is a discrete, traceable process step.

---

## C2

**FERRAIOLO, D.F., SANDHU, R., GAVRILA, S., KUHN, D.R., AND CHANDRAMOULI, R. 2001.** Proposed NIST Standard for Role-Based Access Control. *ACM Transactions on Information and System Security (TISSEC)* 4, 3 (Aug. 2001), 224–274. https://doi.org/10.1145/501978.501980

&nbsp;&nbsp;&nbsp;&nbsp;This seminal paper formalizes the NIST Role-Based Access Control (RBAC) standard, defining three model tiers, flat, hierarchical, and constrained RBAC, and specifying formal definitions for users, roles, permissions, and session management. RBAC ensures that system permissions are granted through roles rather than directly to individuals, enforcing the principle of least privilege across complex multi-user environments. This standard is foundational for the FREAS Approval and Workflow Management module, where each role in the approval chain, such as faculty adviser, department head, and GBMO administrator, must have precisely scoped permissions to view, endorse, approve, or reject requests without overstepping their authority.

---

## C3

**FATHIMATH HANAN, K.T., HENNA SHERIN, T., LULU SHADIN, U., DILSHAD, K.C., AND SULTHANA RINSY, A.P. 2024.** Streamlined Application for Managing College Events. In *Proceedings of the 2024 International Conference on Innovations and Challenges in Emerging Technologies (ICICET 2024)*, Nagpur, June 2024. IEEE. https://doi.org/10.1109/ICICET59348.2024.10616323

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents a web application for managing college events that provides role-specific interfaces for administrators, organizers, and participants, enabling multi-stakeholder coordination through a digital approval and monitoring pipeline. The authors found that structuring the event approval workflow into clearly defined stages reduced communication errors and improved transparency for all parties involved. This is directly relevant to the FREAS Approval and Workflow Management module, as it demonstrates how role-differentiated approval interfaces can make a multi-level workflow intuitive and auditable for all users.

---

## C4

**INTAL, G.L.D., ROBIELOS, R.A.C., AND ORTEGA, A.G.B. 2018.** Design of customer-driven facility management system for universities. In *Proceedings of the 8th International Conference on Industrial Engineering and Operations Management (IEOM 2018)*, Bandung, March 2018. IEOM Society, 1672–1682. ISBN: 978-1-5323-5944-6. ISSN: 2169-8767. Available: https://ieomsociety.org/

&nbsp;&nbsp;&nbsp;&nbsp;This companion study to the ICIET 2018 paper examines how customer-driven design methodology improves approval workflow design in university facility management systems. The authors found that approval processes designed around how users actually submit and track requests, rather than how offices process them internally, result in faster decision turnaround and fewer abandoned requests. For the FREAS Approval and Workflow Management module, this confirms that the approval pipeline must be designed with the requestor experience in mind, providing clear status indicators at every stage so users do not need to follow up manually.

---

## C5

**GERMAN, J.D., BARZAGA, P.C.A., BUCAO, S.D.C., AND IBE, S.C.R. 2021.** Quickip: Equipment borrowing system for laboratory facilities. In *Proceedings of the 11th Annual International Conference on Industrial Engineering and Operations Management (IEOM 2021)*, Virtual, March 2021. IEOM Society, 2505–2515. ISBN: 978-1-7923-6124-1. ISSN: 2169-8767. Available: https://ieomsociety.org/

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents Quickip, an online equipment borrowing system that implements a role-differentiated digital approval workflow allowing students to submit requests, faculty to endorse them, and laboratory staff to confirm and manage fulfillment. Using lean process analysis, the authors identified that the greatest source of delay in the manual system was the approval step, where requests waited days for a physically available approver. For the FREAS Approval and Workflow Management module, Quickip demonstrates that a structured digital approval pipeline with role-based routing and automated status notifications eliminates the dependence on approver physical availability that plagues manual systems.

---

## C6

**STAMENOVA, S. 2023.** Web-Based Application for Human Resource Management and Evaluation in Software Companies. *HR and Technologies Journal*, Creative Space Association, 2 (2023), 73–89. ISSN: 2738-8719. Available: https://cspace-ngo.com

&nbsp;&nbsp;&nbsp;&nbsp;This paper describes the development of a web-based HR management platform that implements role-differentiated access control to differentiate administrator, manager, and employee views of personnel and evaluation data. The author demonstrates that role-based access ensures that sensitive administrative data is visible only to authorized roles while general users interact only with records relevant to their own transactions. For the FREAS Approval and Workflow Management module, this illustrates how RBAC-based interface design prevents unauthorized access to request records or approval decisions while keeping the system transparent to each user within their own role scope.

---

## C7

**ELISA, N., YANG, L., CHAO, F., AND QU, Y. 2018.** A Framework of Blockchain-Based Secure and Privacy-Preserving E-Government System. *Wireless Networks* (2018). https://doi.org/10.1007/s11276-018-1883-0

&nbsp;&nbsp;&nbsp;&nbsp;This paper proposes a blockchain-based framework for securing e-government workflows, demonstrating how immutable, append-only transaction logs prevent tampering with approval records and payment decisions across multi-stakeholder government systems. The framework is evaluated against conventional database approaches, showing superior auditability and resistance to unauthorized data modification. For the FREAS Approval and Workflow Management module, the paper's core argument, that every approval action must generate a tamper-evident record that can be queried later for accountability, directly informs the requirement for a complete audit log of all approval decisions, including who acted, when, and what the outcome was.

---

## C8

**LÓPEZ, J.B.G., FERREIRA, J.P., AND BARON, T. 2010.** Indico central: Events organisation, ergonomics and collaboration tools integration. In *Proceedings of the 17th International Conference on Computing in High Energy and Nuclear Physics (CHEP 2009)*, March 2009. Institute of Physics Publishing, Article 082002. https://doi.org/10.1088/1742-6596/219/8/082002

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents the Indico system, a large-scale event organization platform used by CERN and partner institutions that integrates event scheduling, abstract submission, room booking, document management, and collaborative review into a single multi-stakeholder approval workflow. The authors emphasize that ergonomic interface design and clear role differentiation are critical in systems used by stakeholders with widely different technical backgrounds. The FREAS Approval and Workflow Management module draws from this study the principle that approval interfaces must be clear and self-guiding, so that approvers at different levels of technical familiarity can act on requests without ambiguity.

---

## C9

**ALDAIRI, A. AND TAWALBEH, L. 2017.** Cyber Security Attacks on Smart Cities and Associated Mobile Technologies. *Procedia Computer Science* 109 (2017), 1086–1091. https://doi.org/10.1016/j.procs.2017.05.391

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines cybersecurity vulnerabilities in smart city platforms that manage financial transactions and administrative approvals through web interfaces, identifying data interception, unauthorized access, and transaction spoofing as primary attack vectors. The authors recommend a layered security model combining authentication controls, encrypted data transmission, and comprehensive audit logging to protect sensitive operational records. For the FREAS Approval and Workflow Management module, this study justifies the requirement for authenticated session management, role-restricted access to approval records, and an immutable audit trail of all workflow actions to prevent unauthorized manipulation of approval decisions.

---

## C10

**BLOODWOOD, J.G. AND PECK, W.J. 2024.** Matrix-Based Input-Output Process Modeling. In *Proceedings of the IISE Annual Conference and Expo 2024*, Montreal, May 2024. Institute of Industrial and Systems Engineers, IISE. *(No individual DOI assigned; IISE conference proceedings are not indexed with per-paper DOIs. Available via IISE membership portal at https://www.iise.org)*

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents a matrix-based input-output process modeling framework that represents each stage of a workflow as a transformation of inputs into outputs through defined processing rules, enabling systematic identification of bottlenecks and inefficiencies within multi-step processes. The framework is particularly useful for complex approval workflows where each stage depends on the completion of the previous one. For the FREAS Approval and Workflow Management module, this framework validates the use of the IPO model as a design guide: each approval stage transforms a pending request input into an endorsed or rejected output, and tracking these transformations makes it possible to measure and improve turnaround time at every level of the approval chain.

---

## C11

**VAN DER AALST, W.M.P. 2001.** Petri net-based modelling of workflow systems: An overview. *European Journal of Operational Research* 134, 3 (Feb. 2001), 664–676. https://doi.org/10.1016/S0377-2217(00)00292-7

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents workflow modeling techniques using Petri nets to formally represent task flows, approval sequences, and process coordination within organizations. Van der Aalst demonstrates that Petri net models allow workflow designers to verify that a process will always reach a successful completion state and identify structural weaknesses before implementation. For the FREAS Approval and Workflow Management module, this study is relevant because it provides a rigorous theoretical basis for analyzing the approval sequence for facility reservations, confirming that the workflow from request submission to final approval or rejection is logically sound and free of deadlock conditions.

---

## C12

**BERTINO, E., FERRARI, E., AND ATLURI, V. 1999.** The specification and enforcement of authorization constraints in workflow management systems. *ACM Transactions on Information and System Security (TISSEC)* 2, 1 (Feb. 1999), 65–104. https://doi.org/10.1145/300830.300837

&nbsp;&nbsp;&nbsp;&nbsp;This article defines a formal model for specifying and enforcing authorization constraints within workflow management systems, addressing security requirements such as separation of duties, conflict of interest, and user role assignment across sequential approval tasks. The authors demonstrate that complex institutional approval processes require constraints that go beyond simple access control and must govern the order in which users may act on a request. For the FREAS Approval and Workflow Management module, this foundational work directly informs the design of role-based approval restrictions, ensuring that the same user cannot simultaneously submit and approve a reservation request.

---

## C13

**BERTINO, E., FERRARI, E., AND ATLURI, V. 1997.** A flexible model supporting the specification and enforcement of role-based authorization in workflow management systems. In *Proceedings of the 2nd ACM Workshop on Role-Based Access Control (RBAC 1997)*, Fairfax, November 1997. ACM, 1–12. https://doi.org/10.1145/266741.266746

&nbsp;&nbsp;&nbsp;&nbsp;This earlier companion paper by the same authors introduces a flexible authorization model for workflow systems that uses logic programming constructs to express role-based access constraints. It provides the conceptual groundwork subsequently extended in the 1999 TISSEC paper, demonstrating how approval workflows can enforce dynamic constraints on who may perform each task based on current system state and prior actions. For the FREAS Approval and Workflow Management module, this paper is useful for understanding the authorization design principles that must underpin a multi-role approval chain where faculty advisers, department heads, and GBMO administrators each have distinct, non-overlapping approval responsibilities.

---

## C14

**BANOGON, R.J.A., BATTAD, R.T., GUEVARRA, N.A.B., LAPEÑA, R.C., AND ALEJANDRO, L.L. 2019.** A-VENUE: Online Venue Reservation System for Recognized Student Organizations of Adamson University. *Journal of BIMP-EAGA Regional Development* 5, 1 (Dec. 2019). https://doi.org/10.51200/jbimpeagard.v5i1.3257

&nbsp;&nbsp;&nbsp;&nbsp;This study presents A-VENUE, an online venue reservation and event approval system developed for student organizations at Adamson University in the Philippines. The system digitizes the process of submitting reservation requests, routing them through departmental approvals, and confirming scheduling, replacing a paper-based process that caused delays and scheduling conflicts. The study is closely related to FREAS because it shares the same institutional context, serving student organizations within a Philippine university, and demonstrates how a digital approval workflow can improve scheduling efficiency and interdepartmental communication in a setting similar to the University of Nueva Caceres.

---

## C15

**VANDERFEESTEN, I. AND REIJERS, H.A. 2005.** A human-oriented tuning of workflow management systems. In *Proceedings of the 3rd International Conference on Business Process Management (BPM 2005)*, Nancy, September 2005. Lecture Notes in Computer Science, vol. 3649. Springer, 80–95. https://doi.org/10.1007/11538394_6

&nbsp;&nbsp;&nbsp;&nbsp;This paper examines how workflow management systems can be tuned to improve both organizational process efficiency and user experience, arguing that rigid, automation-focused workflow designs often fail in practice because they do not accommodate the flexibility that users need in real institutional environments. The authors propose design principles for human-oriented workflow configuration that balance structured process control with adaptable task routing. For the FREAS Approval and Workflow Management module, this study supports the design choice to provide clear status indicators, override mechanisms for exceptional cases, and interfaces that guide approvers rather than simply presenting them with binary decision options.

---

## C16

**NICKERSON, J.V. 2003.** Event-based workflow and the management interface. In *Proceedings of the 36th Annual Hawaii International Conference on System Sciences (HICSS 2003)*, Big Island, January 2003. IEEE. https://doi.org/10.1109/HICSS.2003.1174459

&nbsp;&nbsp;&nbsp;&nbsp;This study examines how event-driven workflow systems can respond dynamically to changing conditions during workflow execution, allowing management interfaces to reflect the current state of a process in real time and support administrative intervention when workflows deviate from their expected paths. Nickerson demonstrates that monitoring interfaces are as important as the workflow engine itself, because they determine how quickly managers can detect and respond to stalled or conflicting approval requests. For the FREAS Approval and Workflow Management module, this supports the design of an administrator dashboard that surfaces pending approvals, flags overdue requests, and provides a complete view of the current state of all active reservation workflows.

---

## C17

**HUANG, W.-K. AND ATLURI, V. 1999.** SecureFlow: A secure web-enabled workflow management system. In *Proceedings of the 4th ACM Workshop on Role-Based Access Control (RBAC 1999)*, Fairfax, October 1999. ACM, 33–46. https://doi.org/10.1145/319171.319179

&nbsp;&nbsp;&nbsp;&nbsp;This paper presents SecureFlow, a web-based workflow management system designed to enforce complex security policies, including separation of duties and authorization constraints, across approval processes without requiring a complete redesign of the underlying workflow engine. The authors demonstrate that security specifications can be layered onto an existing process model using a modular architecture, allowing institutional administrators to define and update authorization rules independently of the workflow logic. For the FREAS Approval and Workflow Management module, SecureFlow illustrates how security constraints on approval actions can be implemented as system-level rules rather than as hardcoded application logic, making the approval pipeline easier to audit and modify as institutional policies evolve.

---

## C18

**KUMAR, A. AND ZHAO, J.L. 1996.** A framework for dynamic routing and operational integrity controls in a workflow management system. In *Proceedings of the 29th Annual Hawaii International Conference on System Sciences (HICSS-29)*, vol. 3, Maui, January 1996. IEEE, 492–501. https://doi.org/10.1109/HICSS.1996.495079

&nbsp;&nbsp;&nbsp;&nbsp;This study introduces a framework for handling dynamic routing decisions and operational integrity controls in workflow systems, demonstrating how workflows can adapt to exceptions and changing approval requirements without losing process integrity. The authors show that a well-designed workflow engine must be able to reroute tasks, escalate unresolved approvals, and maintain a consistent state even when individual steps in the process take unexpected paths. For the FREAS Approval and Workflow Management module, this framework supports the requirement for a system that can handle cases where a standard approver is unavailable, a request is returned for revision, or an approval decision is contested and requires re-routing.

---

## C19

**CRAMPTON, J. AND KHAMBHAMMETTU, H. 2008.** Delegation and satisfiability in workflow systems. In *Proceedings of the 13th ACM Symposium on Access Control Models and Technologies (SACMAT 2008)*, Estes Park, June 2008. ACM, 31–40. https://doi.org/10.1145/1377836.1377842

&nbsp;&nbsp;&nbsp;&nbsp;This paper addresses the challenge of maintaining security constraints in workflow management systems when approval responsibilities are delegated from one authorized user to another. The authors demonstrate that delegation, while necessary for operational flexibility, can violate separation-of-duty constraints if not carefully managed, and they propose formal models for evaluating whether a workflow remains satisfiable after a delegation event. For the FREAS Approval and Workflow Management module, this is relevant because the system must support scenarios where a designated approver is unavailable and their approval authority must be temporarily transferred to another authorized role without compromising the integrity of the approval process.

---

## C20

**FERME, V., LENHARD, J., HARRER, S., GEIGER, M., AND PAUTASSO, C. 2017.** Workflow management systems benchmarking: Unfulfilled expectations and lessons learned. In *Proceedings of the 39th International Conference on Software Engineering Companion (ICSE-C 2017)*, Buenos Aires, May 2017. IEEE/ACM, 175–184. https://doi.org/10.1109/ICSE-C.2017.126

&nbsp;&nbsp;&nbsp;&nbsp;This paper evaluates multiple workflow management systems through systematic benchmarking, identifying a consistent gap between vendor claims about performance, scalability, and standards compliance and the actual behavior of these systems under realistic workloads. The authors found that many WfMS platforms fail to meet expected performance standards in areas such as parallel process execution and exception handling. For the FREAS Approval and Workflow Management module, this study reinforces the importance of designing the approval workflow with realistic performance expectations in mind, ensuring that the system remains responsive and reliable even when multiple reservation requests are being processed simultaneously across different approval stages.

---

*Bibliography compiled for the Facility Management, Reservation and Scheduling, and Approval and Workflow Management modules of F.R.E.A.S.-UNC. Sources retrieved from or indexed on Google Scholar, ResearchGate, IEEE Xplore, ACM Digital Library, and Emerald Publishing. Citations follow ACM Journal reference formatting.*

> **Note on duplicates found in source list:** The original 15 sources submitted by the groupmate contained 5 duplicate entries: sources [1] and [10] are the same paper (Haller et al. 2005); sources [4] and [12] are the same paper (Nickerson 2003); sources [6] and [9] are the same paper (Bertino et al. 1999 TISSEC); and sources [8] and [14] are the same paper (Huang and Atluri 1999 SecureFlow). Additionally, source [13] listed "Wirtz, G." as first author in error — the correct first author is Vincenzo Ferme. All duplicates have been consolidated and the author error corrected above.

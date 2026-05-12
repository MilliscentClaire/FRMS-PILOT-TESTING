import imgSealOfUniversityOfNuevaCaceres1 from "figma:asset/e891cd79232c4275cd421a2a9d9253c3639c5156.png";
import imgUnsplashEVgsAbL51Rk from "figma:asset/c3f346fbd411667ab32612b13c71365243c0a9fe.png";

function Text() {
  return (
    <div className="absolute content-stretch flex h-[24px] items-start left-[207.89px] top-[0.29px] w-[194px]" data-name="Text">
      <p className="font-['Averia_Serif_Libre:Regular',_sans-serif] leading-[24px] not-italic relative shrink-0 text-[#8b1538] text-[24px] text-center text-nowrap whitespace-pre">F.R.E.A.S.-UNC</p>
    </div>
  );
}

function Heading1() {
  return (
    <div className="absolute h-[24px] left-[253.11px] top-[304.71px] w-[448px]" data-name="Heading 1">
      <p className="absolute font-['Arimo:Regular',_sans-serif] font-normal leading-[24px] left-[138.89px] text-[24px] text-center text-neutral-950 text-nowrap top-[0.29px] translate-x-[-50%] whitespace-pre">Sign In to</p>
      <Text />
    </div>
  );
}

function PrimitiveLabel() {
  return (
    <div className="content-stretch flex gap-[8px] h-[15.986px] items-center relative shrink-0 w-full" data-name="Primitive.label">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#4a5565] text-[15px] tracking-[0.3px] uppercase">Login As</p>
    </div>
  );
}

function PrimitiveSpan() {
  return (
    <div className="h-[20px] relative shrink-0 w-[47.889px]" data-name="Primitive.span">
      <div className="bg-clip-padding border-0 border-[transparent] border-solid box-border content-stretch flex gap-[8px] h-[20px] items-center overflow-clip relative rounded-[inherit] w-[47.889px]">
        <p className="font-['Arimo:Regular',_sans-serif] font-normal leading-[20px] relative shrink-0 text-[14px] text-neutral-950 text-nowrap whitespace-pre">Student</p>
      </div>
    </div>
  );
}

function Icon() {
  return (
    <div className="relative shrink-0 size-[16px]" data-name="Icon">
      <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 16 16">
        <g id="Icon" opacity="0.5">
          <path d="M4 6L8 10L12 6" id="Vector" stroke="var(--stroke-0, #0A0A0A)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.33333" />
        </g>
      </svg>
    </div>
  );
}

function PrimitiveButton() {
  return (
    <div className="bg-gray-200 h-[36px] relative rounded-[8px] shadow-[0px_4px_4px_0px_rgba(0,0,0,0.25)] shrink-0 w-full" data-name="Primitive.button">
      <div className="flex flex-row items-center size-full">
        <div className="box-border content-stretch flex h-[36px] items-center justify-between px-[12px] py-0 relative w-full">
          <PrimitiveSpan />
          <Icon />
        </div>
      </div>
    </div>
  );
}

function Container() {
  return (
    <div className="absolute content-stretch flex flex-col gap-[8px] h-[59.986px] items-start left-0 top-0 w-[448px]" data-name="Container">
      <PrimitiveLabel />
      <PrimitiveButton />
    </div>
  );
}

function PrimitiveLabel1() {
  return (
    <div className="content-stretch flex gap-[8px] h-[15.986px] items-center relative shrink-0 w-full" data-name="Primitive.label">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#4a5565] text-[15px] tracking-[0.3px] uppercase">Username</p>
    </div>
  );
}

function Input() {
  return <div className="bg-gray-200 h-[48px] rounded-[8px] shadow-[0px_4px_4px_0px_rgba(0,0,0,0.25)] shrink-0 w-full" data-name="Input" />;
}

function Container1() {
  return (
    <div className="absolute content-stretch flex flex-col gap-[8px] h-[71.986px] items-start left-0 top-[83.99px] w-[448px]" data-name="Container">
      <PrimitiveLabel1 />
      <Input />
    </div>
  );
}

function PrimitiveLabel2() {
  return (
    <div className="h-[15.986px] relative shrink-0 w-[66.458px]" data-name="Primitive.label">
      <div className="bg-clip-padding border-0 border-[transparent] border-solid box-border content-stretch flex gap-[8px] h-[15.986px] items-center relative w-[66.458px]">
        <p className="font-['Arimo:Regular',_sans-serif] font-normal leading-[16px] relative shrink-0 text-[#4a5565] text-[15px] text-nowrap tracking-[0.3px] uppercase whitespace-pre">Password</p>
      </div>
    </div>
  );
}

function Button() {
  return (
    <div className="h-[15.986px] relative shrink-0 w-[121.278px]" data-name="Button">
      <div className="bg-clip-padding border-0 border-[transparent] border-solid box-border h-[15.986px] w-[121.278px]" />
    </div>
  );
}

function Container2() {
  return (
    <div className="h-[15.986px] relative shrink-0 w-full" data-name="Container">
      <div className="flex flex-row items-center size-full">
        <div className="content-stretch flex h-[15.986px] items-center justify-between relative w-full">
          <PrimitiveLabel2 />
          <Button />
          <p className="font-['Arimo:Regular',_sans-serif] font-normal leading-[16px] relative shrink-0 text-[#6a7282] text-[14px] text-nowrap whitespace-pre">Forgot your password?</p>
        </div>
      </div>
    </div>
  );
}

function Input1() {
  return <div className="bg-gray-200 h-[48px] rounded-[8px] shadow-[0px_4px_4px_0px_rgba(0,0,0,0.25)] shrink-0 w-full" data-name="Input" />;
}

function Container3() {
  return (
    <div className="absolute content-stretch flex flex-col gap-[8px] h-[71.986px] items-start left-0 top-[179.97px] w-[448px]" data-name="Container">
      <Container2 />
      <Input1 />
    </div>
  );
}

function Button1() {
  return (
    <div className="absolute bg-[#c41e3a] h-[48px] left-0 rounded-[8px] shadow-[0px_4px_4px_0px_rgba(0,0,0,0.25)] top-[275.96px] w-[448px]" data-name="Button">
      <p className="absolute font-['Arimo:Regular',_sans-serif] font-normal leading-[20px] left-[202px] text-[14px] text-nowrap text-white top-[12px] whitespace-pre">Sign In</p>
    </div>
  );
}

function Form() {
  return (
    <div className="absolute h-[323.958px] left-[253.11px] top-[360.71px] w-[448px]" data-name="Form">
      <Container />
      <Container1 />
      <Container3 />
      <Button1 />
    </div>
  );
}

function Paragraph() {
  return (
    <div className="content-stretch flex h-[15.986px] items-start relative shrink-0 w-full" data-name="Paragraph">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#4a5565] text-[12px]">Demo Credentials:</p>
    </div>
  );
}

function Paragraph1() {
  return (
    <div className="content-stretch flex h-[15.986px] items-start relative shrink-0 w-full" data-name="Paragraph">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#6a7282] text-[12px]">Student: student@unc.edu.ph / student123</p>
    </div>
  );
}

function Paragraph2() {
  return (
    <div className="content-stretch flex h-[15.986px] items-start relative shrink-0 w-full" data-name="Paragraph">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#6a7282] text-[12px]">Faculty: faculty@unc.edu.ph / faculty123</p>
    </div>
  );
}

function Paragraph3() {
  return (
    <div className="content-stretch flex h-[15.986px] items-start relative shrink-0 w-full" data-name="Paragraph">
      <p className="basis-0 font-['Arimo:Regular',_sans-serif] font-normal grow leading-[16px] min-h-px min-w-px relative shrink-0 text-[#6a7282] text-[12px]">Admin: admin@unc.edu.ph / admin123</p>
    </div>
  );
}

function Container4() {
  return (
    <div className="content-stretch flex flex-col gap-[4px] h-[55.958px] items-start relative shrink-0 w-full" data-name="Container">
      <Paragraph1 />
      <Paragraph2 />
      <Paragraph3 />
    </div>
  );
}

function Container5() {
  return (
    <div className="absolute bg-gray-50 box-border content-stretch flex flex-col gap-[8px] h-[113.722px] items-start left-[253.11px] pb-[0.889px] pt-[16.889px] px-[16.889px] rounded-[10px] top-[716.67px] w-[448px]" data-name="Container">
      <div aria-hidden="true" className="absolute border-[0.889px] border-gray-200 border-solid inset-0 pointer-events-none rounded-[10px]" />
      <Paragraph />
      <Container4 />
    </div>
  );
}

function Container6() {
  return (
    <div className="absolute bg-white h-[1007.11px] left-[-4px] top-0 w-[954.222px]" data-name="Container">
      <Heading1 />
      <Form />
      <Container5 />
      <div className="absolute h-[160px] left-[397px] top-[94px] w-[159px]" data-name="Seal_of_University_of_Nueva_Caceres 1">
        <img alt="" className="absolute inset-0 max-w-none object-50%-50% object-cover pointer-events-none size-full" src={imgSealOfUniversityOfNuevaCaceres1} />
      </div>
    </div>
  );
}

function Heading2() {
  return (
    <div className="absolute h-[40px] left-[1063px] top-[414px] w-[749.861px]" data-name="Heading 2">
      <p className="absolute font-['Averia_Serif_Libre:Regular',_sans-serif] leading-[40px] left-[393.11px] not-italic text-[48px] text-center text-nowrap text-white top-[29.56px] translate-x-[-50%] whitespace-pre">F.R.E.A.S-UNC</p>
    </div>
  );
}

function SignIn() {
  return (
    <div className="absolute h-[1007.11px] left-0 top-0 w-[1908.44px]" data-name="SignIn">
      <Container6 />
      <div className="absolute bottom-[0.11px] right-[0.44px] top-0 w-[954px]" data-name="unsplash:EVgsAbL51Rk">
        <img alt="" className="absolute inset-0 max-w-none object-50%-50% object-cover pointer-events-none size-full" src={imgUnsplashEVgsAbL51Rk} />
      </div>
      <div className="absolute bottom-[0.11px] right-[0.44px] top-0 w-[954px]">
        <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 954 1007">
          <path d="M0 0H954V1007H0V0Z" fill="var(--fill-0, #131315)" fillOpacity="0.3" id="Rectangle 3" />
        </svg>
      </div>
      <Heading2 />
      <p className="absolute font-['B612_Mono:Regular',_sans-serif] h-[75px] leading-[28px] left-[1431px] not-italic text-[20px] text-center text-white top-[496px] translate-x-[-50%] w-[652px]">Facility Reservation and Event Approval System for the University of Nueva Caceres</p>
    </div>
  );
}

function SelectItemText() {
  return <div className="h-0 shrink-0 w-full" data-name="SelectItemText" />;
}

function SlotClone() {
  return (
    <div className="absolute box-border content-stretch flex flex-col items-start left-[252.11px] pb-0 pr-[253.111px] size-px top-[419.69px]" data-name="SlotClone">
      {[...Array(3).keys()].map((_, i) => (
        <SelectItemText key={i} />
      ))}
    </div>
  );
}

export default function AutomatedFacilityReservationSystem() {
  return (
    <div className="bg-white relative size-full" data-name="Facility Reservation System">
      <SignIn />
      <SlotClone />
    </div>
  );
}
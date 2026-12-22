import type { AdtObjectKind } from "../core/adtTaxonomy";

export interface AdtTemplate {
  id: string;
  label: string;
  description: string;
  render: (ctx: { name: string; description: string; ref: string }) => string;
}

/**
 * Mirrors the official Eclipse ADT 3.62.1 templates extracted from:
 * - com.sap.adt.cds.ddl.ui (17 DDL templates)
 * - com.sap.adt.cds.dcl.ui (7 DCL templates)
 * - com.sap.adt.cds.ddlx.ui (4 DDLX templates)
 * - com.sap.adt.cds.srvd.ui (2 SRVD templates)
 * - com.sap.adt.cds.behaviordefinition.ui + RAP flavors
 * - ABAP Class / Interface / Program / Include standard patterns
 */
export const ADT_TEMPLATES: Partial<Record<AdtObjectKind, AdtTemplate[]>> = {
  DDLS: [
    {
      id: "defineViewEntity",
      label: "Define View Entity",
      description: "Standard CDS view entity",
      render: ({ name, description, ref }) =>
        `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\n@Metadata.ignorePropagatedAnnotations: true\ndefine view entity ${name}\n  as select from ${ref || "data_source_name"}\n{\n  key field_name as AliasName\n}\n`,
    },
    {
      id: "defineRootViewEntity",
      label: "Define Root View Entity",
      description: "RAP root CDS view entity",
      render: ({ name, description, ref }) =>
        `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\n@Metadata.ignorePropagatedAnnotations: true\ndefine root view entity ${name}\n  as select from ${ref || "data_source_name"}\n{\n  key field_name as AliasName\n}\n`,
    },
    {
      id: "defineViewEntityWithToParent",
      label: "Define View Entity with To-Parent Association",
      description: "Child CDS view entity for RAP composition",
      render: ({ name, description, ref }) =>
        `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\ndefine view entity ${name}\n  as select from ${ref || "data_source_name"}\n  association to parent ${ref ? `${ref}_PARENT` : "parent_entity"} as _Parent on $projection.ParentKey = _Parent.KeyField\n{\n  key field_name  as AliasName,\n      parent_key  as ParentKey,\n      _Parent\n}\n`,
    },
    {
      id: "defineProjectionView",
      label: "Define Projection View",
      description: "RAP transactional projection view (C-view)",
      render: ({ name, description, ref }) =>
        `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\n@Metadata.allowExtensions: true\ndefine root view entity ${name}\n  provider contract transactional_query\n  as projection on ${ref || "ZI_ROOT_ENTITY"}\n{\n  key KeyField\n}\n`,
    },
    {
      id: "defineAnalyticalProjectionView",
      label: "Define Analytical Projection View",
      description: "Analytical query projection view",
      render: ({ name, description, ref }) =>
        `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\ndefine transient view entity ${name}\n  provider contract analytical_query\n  as projection on ${ref || "ZI_CUBE_ENTITY"}\n{\n  key KeyField\n}\n`,
    },
    {
      id: "defineView",
      label: "Define View (obsolete as of AS ABAP 7.57)",
      description: "Classic DDIC-based CDS view",
      render: ({ name, description, ref }) =>
        `@AbapCatalog.sqlViewName: '${name.slice(0, 16)}'\n@AbapCatalog.compiler.compareFilter: true\n@AbapCatalog.preserveKey: true\n@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${description}'\ndefine view ${name}\n  as select from ${ref || "data_source_name"}\n{\n  key field_name as AliasName\n}\n`,
    },
    {
      id: "extendViewEntity",
      label: "Extend View Entity",
      description: "Extend an existing CDS view entity",
      render: ({ name, ref }) =>
        `extend view entity ${ref || "BASE_VIEW_ENTITY"} with\n{\n  // Add extension fields here\n}\n`,
    },
    {
      id: "extendView",
      label: "Extend View",
      description: "Extend a classic DDIC-based CDS view",
      render: ({ name, ref }) =>
        `@AbapCatalog.sqlViewAppendName: '${name.slice(0, 16)}'\n@EndUserText.label: 'Extension for ${ref || name}'\nextend view ${ref || "BASE_VIEW"} with ${name}\n{\n  // Add extension fields here\n}\n`,
    },
    {
      id: "extendAbstractEntity",
      label: "Extend Abstract Entity",
      description: "Extend a CDS abstract entity",
      render: ({ ref }) =>
        `extend abstract entity ${ref || "BASE_ABSTRACT_ENTITY"} with\n{\n  // Add extension elements here\n}\n`,
    },
    {
      id: "extendCustomEntity",
      label: "Extend Custom Entity",
      description: "Extend a CDS custom entity",
      render: ({ ref }) =>
        `extend custom entity ${ref || "BASE_CUSTOM_ENTITY"} with\n{\n  // Add extension elements here\n}\n`,
    },
    {
      id: "defineTableFunction",
      label: "Define Table Function with Parameters",
      description: "AMDP-backed CDS table function",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\n@ClientHandling.type: #CLIENT_DEPENDENT\ndefine table function ${name}\n  with parameters\n    @Environment.systemField: #CLIENT\n    p_client : abap.clnt\nreturns {\n  client : abap.clnt;\n  key_id : abap.char(10);\n}\nimplemented by method zcl_amdp_class=>method_name;\n`,
    },
    {
      id: "defineAbstractEntity",
      label: "Define Abstract Entity with Parameters",
      description: "RAP action/function parameter or output structure",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\ndefine abstract entity ${name}\n  with parameters\n    p_param : abap.char(10)\n{\n  field_name : abap.char(40);\n}\n`,
    },
    {
      id: "defineHierarchy",
      label: "Define Parent Child Hierarchy",
      description: "CDS parent-child hierarchy",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\ndefine hierarchy ${name}\n  as parent child hierarchy(\n    source ${ref || "source_cds_view"}\n    child to parent association _Parent\n    start where ParentId is initial\n    siblings order by NodeId ascending\n  )\n{\n  key NodeId,\n      ParentId\n}\n`,
    },
    {
      id: "defineCustomEntity",
      label: "Define Custom Entity with Parameters",
      description: "Unmanaged OData/API query entity",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\n@ObjectModel.query.implementedBy: 'ABAP:ZCL_QUERY_IMPL'\ndefine custom entity ${name}\n  with parameters\n    p_param : abap.char(10)\n{\n  key id : abap.char(10);\n}\n`,
    },
    {
      id: "defineTableEntity",
      label: "Define Table Entity",
      description: "CDS-defined database table entity",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\n@ClientHandling.type: #CLIENT_DEPENDENT\n@AbapCatalog.deliveryClass: #APPLICATION_DATA\ndefine table entity ${name}\n{\n  key id : abap.char(10) not null;\n}\n`,
    },
    {
      id: "defineDynamicExternalEntity",
      label: "Define Dynamic External Entity",
      description: "Dynamic external entity",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\ndefine external entity ${name}\n{\n  key id : abap.char(10);\n}\n`,
    },
    {
      id: "defineStaticExternalEntity",
      label: "Define Static External Entity",
      description: "Static external entity",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\ndefine external entity ${name}\n{\n  key id : abap.char(10);\n}\n`,
    },
  ],

  BDEF: [
    {
      id: "managed",
      label: "Managed Behavior Definition",
      description: "RAP managed BO with strict(2)",
      render: ({ name, ref }) => {
        const root = ref || name;
        return `managed implementation in class zbp_${root.toLowerCase()} unique;\nstrict ( 2 );\n\ndefine behavior for ${root}\npersistent table ztable_name\nlock master\nauthorization master ( instance )\n{\n  create;\n  update;\n  delete;\n}\n`;
      },
    },
    {
      id: "unmanaged",
      label: "Unmanaged Behavior Definition",
      description: "RAP unmanaged BO for existing APIs",
      render: ({ name, ref }) => {
        const root = ref || name;
        return `unmanaged implementation in class zbp_${root.toLowerCase()} unique;\nstrict ( 2 );\n\ndefine behavior for ${root}\nlock master\nauthorization master ( instance )\n{\n  create;\n  update;\n  delete;\n}\n`;
      },
    },
    {
      id: "projection",
      label: "Projection Behavior Definition",
      description: "RAP projection BDEF (on C-view)",
      render: ({ name, ref }) => {
        const root = ref || name;
        return `projection;\nstrict ( 2 );\n\ndefine behavior for ${root}\n{\n  use create;\n  use update;\n  use delete;\n}\n`;
      },
    },
    {
      id: "interface",
      label: "Interface Behavior Definition",
      description: "RAP interface contract BDEF",
      render: ({ name, ref }) => {
        const root = ref || name;
        return `interface;\n\ndefine behavior for ${root}\n{\n  use create;\n  use update;\n  use delete;\n}\n`;
      },
    },
    {
      id: "abstract",
      label: "Abstract Behavior Definition",
      description: "Abstract BO behavior definition",
      render: ({ name, ref }) => `abstract;\nstrict ( 2 );\n\ndefine behavior for ${ref || name}\n{\n}\n`,
    },
  ],

  DCLS: [
    {
      id: "simpleConditions",
      label: "Define Role with Simple Conditions",
      description: "DCL role with literal/field condition",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${ref || "ZI_ENTITY"}\n    where field_name = 'VALUE';\n}\n`,
    },
    {
      id: "inherited",
      label: "Define Role with Inherited Conditions",
      description: "Reuse authorization from base CDS view",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${name}\n    where inheriting conditions from entity ${ref || "ZI_ENTITY"};\n}\n`,
    },
    {
      id: "unrestricted",
      label: "Define Role with Unrestricted Access",
      description: "Grant full read access (no WHERE)",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${ref || "ZI_ENTITY"};\n}\n`,
    },
    {
      id: "pfcgAspect",
      label: "Define Role with PFCG Aspect",
      description: "Authorization check against PFCG object",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${ref || "ZI_ENTITY"}\n    where ( FieldName ) = aspect pfcg_auth( AUTH_OBJ, AUTH_FIELD, ACTVT = '03' );\n}\n`,
    },
    {
      id: "genericAspectUsage",
      label: "Define Role with Generic Aspect",
      description: "Use a custom generic aspect",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${ref || "ZI_ENTITY"}\n    where ( FieldName ) = aspect Z_ASPECT;\n}\n`,
    },
    {
      id: "genericAspectDef",
      label: "Define Generic Aspect",
      description: "Define a reusable generic access aspect",
      render: ({ name, description }) =>
        `@EndUserText.label: '${description}'\ndefine aspect ${name} as select from zauth_table\n  with user element uname\n{\n  field_name\n}\n`,
    },
    {
      id: "privilegedOnly",
      label: "Define Role with Privileged Access",
      description: "Allow privileged access only",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${ref || "ZI_ENTITY"}\n    where false;\n}\n`,
    },
  ],

  DDLX: [
    {
      id: "annotateView",
      label: "Annotate View",
      description: "Metadata extension for a CDS view",
      render: ({ ref }) => `@Metadata.layer: #CORE\nannotate view ${ref || "ZC_ENTITY"} with\n{\n  @UI.lineItem: [{ position: 10 }]\n  KeyField;\n}\n`,
    },
    {
      id: "annotateViewWithParams",
      label: "Annotate View with Parameters",
      description: "Metadata extension with parameter annotations",
      render: ({ ref }) => `@Metadata.layer: #CORE\nannotate view ${ref || "ZC_ENTITY"} with\n  parameters\n    p_param\n{\n  @UI.lineItem: [{ position: 10 }]\n  KeyField;\n}\n`,
    },
    {
      id: "annotateEntity",
      label: "Annotate Entity",
      description: "Metadata extension for a CDS view entity",
      render: ({ ref }) => `@Metadata.layer: #CORE\nannotate entity ${ref || "ZC_ENTITY"} with\n{\n  @UI.lineItem: [{ position: 10 }]\n  KeyField;\n}\n`,
    },
    {
      id: "annotateEntityWithParams",
      label: "Annotate Entity with Parameters",
      description: "Metadata extension for parameterized entity",
      render: ({ ref }) => `@Metadata.layer: #CORE\nannotate entity ${ref || "ZC_ENTITY"} with\n  parameters\n    p_param\n{\n  @UI.lineItem: [{ position: 10 }]\n  KeyField;\n}\n`,
    },
  ],

  SRVD: [
    {
      id: "defineService",
      label: "Define Service",
      description: "Expose CDS entities as an OData service",
      render: ({ name, description, ref }) =>
        `@EndUserText.label: '${description}'\ndefine service ${name} {\n  expose ${ref || "ZC_ENTITY"} as Entity;\n}\n`,
    },
    {
      id: "extendService",
      label: "Extend Service",
      description: "Extend an existing service definition",
      render: ({ ref }) =>
        `extend service ${ref || "ZUI_BASE_SERVICE"} with {\n  expose ZC_EXTENSION_ENTITY as ExtensionEntity;\n}\n`,
    },
  ],

  CLAS: [
    {
      id: "standardClass",
      label: "Standard ABAP Class",
      description: "Public final class",
      render: ({ name }) =>
        `CLASS ${name.toLowerCase()} DEFINITION\n  PUBLIC\n  FINAL\n  CREATE PUBLIC.\n\n  PUBLIC SECTION.\n  PROTECTED SECTION.\n  PRIVATE SECTION.\nENDCLASS.\n\nCLASS ${name.toLowerCase()} IMPLEMENTATION.\nENDCLASS.\n`,
    },
    {
      id: "runnableClass",
      label: "Runnable Class (IF_OO_ADT_CLASRUN)",
      description: "Executable console class for F9 Run",
      render: ({ name }) =>
        `CLASS ${name.toLowerCase()} DEFINITION\n  PUBLIC\n  FINAL\n  CREATE PUBLIC.\n\n  PUBLIC SECTION.\n    INTERFACES if_oo_adt_clasrun.\nENDCLASS.\n\nCLASS ${name.toLowerCase()} IMPLEMENTATION.\n  METHOD if_oo_adt_clasrun~main.\n    out->write( 'Hello from ${name}!' ).\n  ENDMETHOD.\nENDCLASS.\n`,
    },
    {
      id: "exceptionClass",
      label: "Exception Class (CX_STATIC_CHECK)",
      description: "Custom ABAP exception class",
      render: ({ name }) =>
        `CLASS ${name.toLowerCase()} DEFINITION\n  PUBLIC\n  INHERITING FROM cx_static_check\n  FINAL\n  CREATE PUBLIC.\n\n  PUBLIC SECTION.\n    METHODS constructor\n      IMPORTING\n        textid   LIKE textid OPTIONAL\n        previous LIKE previous OPTIONAL.\nENDCLASS.\n\nCLASS ${name.toLowerCase()} IMPLEMENTATION.\n  METHOD constructor ##ADT_SUPPRESS_GENERATION.\n    super->constructor( textid = textid previous = previous ).\n  ENDMETHOD.\nENDCLASS.\n`,
    },
    {
      id: "unitTestClass",
      label: "ABAP Unit Test Class",
      description: "Class with FOR TESTING setup",
      render: ({ name }) =>
        `CLASS ${name.toLowerCase()} DEFINITION\n  PUBLIC\n  FINAL\n  CREATE PUBLIC\n  FOR TESTING\n  DURATION SHORT\n  RISK LEVEL HARMLESS.\n\n  PRIVATE SECTION.\n    METHODS test_sample FOR TESTING.\nENDCLASS.\n\nCLASS ${name.toLowerCase()} IMPLEMENTATION.\n  METHOD test_sample.\n    cl_abap_unit_assert=>assert_true( abap_true ).\n  ENDMETHOD.\nENDCLASS.\n`,
    },
    {
      id: "behaviorPool",
      label: "RAP Behavior Pool Class",
      description: "CLASS ... FOR BEHAVIOR OF",
      render: ({ name, ref }) =>
        `CLASS ${name.toLowerCase()} DEFINITION\n  PUBLIC\n  ABSTRACT\n  FINAL\n  FOR BEHAVIOR OF ${(ref || "ZI_ENTITY").toLowerCase()}.\nENDCLASS.\n\nCLASS ${name.toLowerCase()} IMPLEMENTATION.\nENDCLASS.\n`,
    },
  ],

  PROG: [
    {
      id: "executableReport",
      label: "Executable Report",
      description: "Standard ABAP report",
      render: ({ name }) =>
        `REPORT ${name.toLowerCase()}.\n\nSTART-OF-SELECTION.\n  WRITE: / 'Hello from ${name}'.\n`,
    },
    {
      id: "alvReport",
      label: "ALV Report (CL_SALV_TABLE)",
      description: "Report skeleton with TOP/SEL/F01 comment markers",
      render: ({ name }) =>
        `REPORT ${name.toLowerCase()}.\n\nSELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.\n  PARAMETERS p_max TYPE i DEFAULT 100.\nSELECTION-SCREEN END OF BLOCK b1.\n\nSTART-OF-SELECTION.\n  \" TODO: Select data and display via cl_salv_table=>factory\n`,
    },
  ],

  INCL: [
    {
      id: "genericInclude",
      label: "Generic Include",
      description: "Blank ABAP include",
      render: ({ name }) => `*&---------------------------------------------------------------------*\n*& Include ${name}\n*&---------------------------------------------------------------------*\n`,
    },
    {
      id: "topInclude",
      label: "TOP Include (Data Declarations)",
      description: "Global types & variables include",
      render: ({ name }) => `*&---------------------------------------------------------------------*\n*& Include ${name} — Global Declarations\n*&---------------------------------------------------------------------*\n\nTYPES: BEGIN OF ty_output,\n         id TYPE string,\n       END OF ty_output.\n\nDATA gt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY.\n`,
    },
    {
      id: "selInclude",
      label: "SEL Include (Selection Screen)",
      description: "PARAMETERS & SELECT-OPTIONS include",
      render: ({ name }) => `*&---------------------------------------------------------------------*\n*& Include ${name} — Selection Screen\n*&---------------------------------------------------------------------*\n\nSELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME.\n  PARAMETERS p_max TYPE i DEFAULT 100.\nSELECTION-SCREEN END OF BLOCK b1.\n`,
    },
    {
      id: "f01Include",
      label: "F01 Include (Form Routines)",
      description: "Modular FORM routines include",
      render: ({ name }) => `*&---------------------------------------------------------------------*\n*& Include ${name} — Form Routines\n*&---------------------------------------------------------------------*\n\nFORM fetch_data.\nENDFORM.\n`,
    },
  ],

  INTF: [
    {
      id: "standardInterface",
      label: "Standard ABAP Interface",
      description: "Public interface definition",
      render: ({ name }) => `INTERFACE ${name.toLowerCase()}\n  PUBLIC.\nENDINTERFACE.\n`,
    },
  ],
};

const express     =  require("express");
const router      = require("router");

const ParamLib = require("../../../lib/classParam");
const HtmlLib = require("../../../lib/classHtml");
const UserLib =  require("../../../lib/classUser");
const LogLib =  require("../../../lib/classsLogging");

const param = new ParamLib();
const html = new HtmlLib();
const user = new UserLib();
const log = new LogLib();


async function SetSession(req, UserData) {

    req.session.userid = UserData.FirstName;
    req.session.surname = UserData.LastName;
    req.session.username = UserData.UserID;

    let UserPriv = [];
    let UserGroup = UserData.UserGroup

    const Resp = await param.Find({
        ParameterName: "UserGroupSettings",
        "Field.GroupName": {$in: UserGroup }
    });

    if (Resp.Params) {

        for (let Param of Resp.Params){
            
            let GroupFunctions = Param.Fields.GroupsFunctions;

            for (let Func of GroupFunctions ){

                if (UserPriv.indexOf(func) < 0 ) {
                    UserPriv.push(func)
                }
            }
        }
    }
    req.session.userPriv = UserPriv;
    req.session.UserGroup = UserData.UserGroup;

    UserData.LastLogin = moment(new Date ()).format("YYYY-MM-DD HH:mm:ss");
    const updatedUser = await user.update(UserData);

    return updatedUser.SaveDoc;

}

async function DetermineRedirectOnLogon (req){

    const StnIP = html.fetIpAddress(req);

    return { redirect: "/api/dashboard"}
}


